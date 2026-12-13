import Bottleneck from "bottleneck";
import robotsParser from "robots-parser";
import { assertPublicUrl } from "./guard";

const NORMAL_LIMIT = 10 * 1024 * 1024;
const BULK_LIMIT = 500 * 1024 * 1024;
const ROBOTS_TTL = 24 * 60 * 60 * 1000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type ConnectorKind = "html" | "watch" | "browser" | "api" | "feed" | "ocds";

export interface HuntFetchOptions {
  connector: ConnectorKind;
  headers?: Record<string, string>;
  etag?: string | null;
  lastModified?: string | null;
  streaming?: boolean;
  timeoutMs?: number;
}
export interface HuntFetchResult {
  response: Response;
  finalUrl: string;
  blocked: boolean;
  blockedByRobots: boolean;
  crawlDelayMs?: number;
}

export interface HuntContactConfig {
  contactUrl?: string;
  contactEmail?: string;
}
type HuntRequest = { response: Response; finalUrl: string; host: string };
type RobotsEntry = {
  expires: number;
  rules: ReturnType<typeof robotsParser>;
  denied?: string;
  delayMs?: number;
};

export function createHuntFetch(config: HuntContactConfig) {
  if (!config.contactUrl || !config.contactEmail) {
    throw new Error(
      "HUNT_CONTACT_URL and HUNT_CONTACT_EMAIL are required to start the hunting worker",
    );
  }
  const userAgent = `CyneFormHunter/1.0 (+${config.contactUrl}; ${config.contactEmail})`;
  const limiters = new Map<string, Bottleneck>();
  const robotsCache = new Map<string, RobotsEntry>();
  const hostPauses = new Map<string, number>();
  const denials = new Map<string, number>();
  const limiterFor = (host: string) => {
    let limiter = limiters.get(host);
    if (!limiter) {
      limiter = new Bottleneck({ maxConcurrent: 1, minTime: 2000 });
      limiters.set(host, limiter);
    }
    return limiter;
  };

  async function request(
    url: string,
    headers: Record<string, string>,
    timeoutMs: number,
    checkRobots = false,
  ): Promise<HuntRequest> {
    let current = url;
    for (let hop = 0; hop <= 5; hop++) {
      await assertPublicUrl(current);
      if (checkRobots) {
        const robots = await robotsFor(current);
        if (robots.denied || robots.rules.isAllowed(current, "CyneFormHunter") === false) {
          const error = new Error(robots.denied ?? "Disallowed by robots.txt");
          error.name = "HUNT_ROBOTS_BLOCKED";
          throw error;
        }
      }
      const host = new URL(current).hostname.toLowerCase();
      const limiter = limiterFor(host);
      const response: Response = await limiter.schedule(async () => {
        const pause = (hostPauses.get(host) ?? 0) - Date.now();
        if (pause > 0) await sleep(pause);
        return fetch(current, {
          redirect: "manual",
          headers: {
            ...headers,
            "user-agent": userAgent,
            accept:
              "application/json,application/atom+xml,application/rss+xml,application/xml,text/html,text/calendar,*/*;q=0.5",
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        current = new URL(location, current).toString();
        continue;
      }
      return { response, finalUrl: current, host };
    }
    throw new Error("Too many redirects");
  }

  async function robotsFor(url: string): Promise<RobotsEntry> {
    const origin = new URL(url).origin;
    const cached = robotsCache.get(origin);
    if (cached && cached.expires > Date.now()) return cached;
    try {
      const { response } = await request(`${origin}/robots.txt`, {}, 20_000);
      if (response.status >= 500) {
        const entry = {
          expires: Date.now() + ROBOTS_TTL,
          rules: robotsParser(`${origin}/robots.txt`, ""),
          denied: `robots.txt unavailable (HTTP ${response.status})`,
        };
        robotsCache.set(origin, entry);
        return entry;
      }
      if (response.status >= 400) {
        const entry = {
          expires: Date.now() + ROBOTS_TTL,
          rules: robotsParser(`${origin}/robots.txt`, ""),
        };
        robotsCache.set(origin, entry);
        return entry;
      }
      const body = await response.text();
      const rules = robotsParser(`${origin}/robots.txt`, body.slice(0, 500_000));
      const delay = rules.getCrawlDelay("CyneFormHunter");
      const entry = {
        expires: Date.now() + ROBOTS_TTL,
        rules,
        delayMs: delay ? Math.min(delay, 30) * 1000 : undefined,
      };
      robotsCache.set(origin, entry);
      return entry;
    } catch (error) {
      const entry = {
        expires: Date.now() + ROBOTS_TTL,
        rules: robotsParser(`${origin}/robots.txt`, "Disallow: /"),
        denied: `robots.txt unavailable: ${(error as Error).message.slice(0, 100)}`,
      };
      robotsCache.set(origin, entry);
      return entry;
    }
  }

  return async function huntFetch(
    url: string,
    options: HuntFetchOptions,
  ): Promise<HuntFetchResult> {
    const headers = new Headers(options.headers);
    if (headers.has("cookie")) throw new Error("Third-party cookies are not allowed");
    if (options.etag) headers.set("if-none-match", options.etag);
    if (options.lastModified) headers.set("if-modified-since", options.lastModified);
    let crawlDelayMs: number | undefined;
    const checksRobots = ["html", "watch", "browser"].includes(options.connector);
    if (checksRobots) {
      const robots = await robotsFor(url);
      crawlDelayMs = robots.delayMs;
      limiterFor(new URL(url).hostname.toLowerCase()).updateSettings({
        minTime: Math.max(2000, crawlDelayMs ?? 0),
      });
      if (robots.denied || robots.rules.isAllowed(url, "CyneFormHunter") === false) {
        return {
          response: new Response(null, {
            status: 451,
            statusText: robots.denied ?? "Disallowed by robots.txt",
          }),
          finalUrl: url,
          blocked: false,
          blockedByRobots: true,
          crawlDelayMs,
        };
      }
    }
    const timeout = Math.min(options.timeoutMs ?? 20_000, 20_000);
    let fetched: Awaited<ReturnType<typeof request>>;
    try {
      fetched = await request(url, Object.fromEntries(headers.entries()), timeout, checksRobots);
    } catch (error) {
      if ((error as Error).name === "HUNT_ROBOTS_BLOCKED") {
        return {
          response: new Response(null, { status: 451, statusText: (error as Error).message }),
          finalUrl: url,
          blocked: false,
          blockedByRobots: true,
          crawlDelayMs,
        };
      }
      throw error;
    }
    const { response: initial, finalUrl, host } = fetched;
    let response = initial;
    const denied = [401, 403, 429].includes(response.status);
    const consecutive = denied ? (denials.get(host) ?? 0) + 1 : 0;
    denials.set(host, consecutive);
    if (response.status === 429 || response.headers.has("retry-after")) {
      const retryAfter = response.headers.get("retry-after");
      const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : 0;
      const date = retryAfter ? Date.parse(retryAfter) : Number.NaN;
      const until = seconds
        ? Date.now() + seconds * 1000
        : Number.isNaN(date)
          ? Date.now() + 30_000
          : date;
      hostPauses.set(host, Math.max(hostPauses.get(host) ?? 0, until));
    }
    if (response.ok && response.status !== 304) {
      const maxBytes = options.streaming ? BULK_LIMIT : NORMAL_LIMIT;
      const size = Number(response.headers.get("content-length") ?? 0);
      if (size > maxBytes) {
        await response.body?.cancel();
        throw new Error(`Response exceeds ${maxBytes} byte limit`);
      }
      if (!options.streaming) {
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength > maxBytes) throw new Error(`Response exceeds ${maxBytes} byte limit`);
        response = new Response(bytes, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        });
      }
    }
    return {
      response,
      finalUrl,
      blocked: denied && consecutive >= 3,
      blockedByRobots: false,
      crawlDelayMs,
    };
  };
}
