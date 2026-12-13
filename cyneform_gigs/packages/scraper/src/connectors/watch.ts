import { createHash } from "node:crypto";
import * as cheerio from "cheerio";
import { z } from "zod";
import type { Connector, ConnectorContext, ConnectorResult } from "./types";

export const WatchConfigSchema = z.object({
  urls: z.array(z.url()).min(1).max(5),
  selector: z.string().max(300).optional(),
  mode: z.enum(["links", "text"]),
  linkFilter: z.string().max(300).optional(),
  baseUrl: z.url().optional(),
  browser: z.boolean().default(false),
});
export type WatchConfig = z.infer<typeof WatchConfigSchema>;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const text = (v: string) => v.replace(/\s+/g, " ").trim();
const sameHost = (a: string, b: string) => {
  try {
    return new URL(a).hostname === new URL(b).hostname;
  } catch {
    return false;
  }
};
export function detectClosingDate(body: string): string | undefined {
  const $ = cheerio.load(body);
  const time = $("time[datetime]")
    .map((_, el) => $(el).attr("datetime"))
    .get()
    .find(Boolean);
  if (time) return time;
  const plain = text($.root().text());
  const match = plain.match(
    /(?:closing date|deadline|closes on|submission deadline)\s*[:-]?\s*((?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4})|(?:\d{1,2}-[A-Za-z]{3}-\d{4})|(?:[A-Za-z]+\s+\d{1,2},?\s+\d{4}))/i,
  );
  return match?.[1];
}

export const watchConnector: Connector<WatchConfig> = {
  id: "watch",
  configSchema: WatchConfigSchema,
  async run(ctx: ConnectorContext, config: WatchConfig): Promise<ConnectorResult> {
    const items: ConnectorResult["items"] = [];
    const errors: ConnectorResult["errors"] = [];
    let pages = 0;
    let blocked = false;
    let matcher: RegExp | undefined;
    try {
      matcher = config.linkFilter ? new RegExp(config.linkFilter, "i") : undefined;
    } catch {
      return {
        items,
        pages,
        errors: [
          {
            url: config.urls[0] ?? "",
            stage: "parse",
            message: "Invalid link filter regular expression",
          },
        ],
        blocked,
      };
    }
    for (const url of config.urls) {
      if (pages >= ctx.maxPages || items.length >= ctx.source.maxItemsPerRun) break;
      try {
        const page = await ctx.fetch(url, { connector: "watch" });
        if (page.blocked || page.blockedByRobots) {
          blocked ||= page.blocked;
          errors.push({
            url,
            stage: page.blockedByRobots ? "robots" : "fetch",
            message: page.response.statusText || `HTTP ${page.response.status}`,
          });
          continue;
        }
        if (!page.response.ok) {
          errors.push({ url, stage: "fetch", message: `HTTP ${page.response.status}` });
          continue;
        }
        const html = await page.response.text();
        const $ = cheerio.load(html);
        pages++;
        if (config.mode === "text") {
          const region = config.selector ? $(config.selector).text() : $.root().text();
          const cleaned = text(region).slice(0, 20_000);
          const key = `watch:text:${url}`;
          const previous = await ctx.state.get(key);
          const currentHash = hash(cleaned);
          if (
            previous?.contentHash &&
            previous.contentHash !== currentHash &&
            (!previous.updatedAt || Date.now() - previous.updatedAt.getTime() >= 86_400_000)
          ) {
            const summary = cleaned
              .split(/(?<=[.!?])\s+/)
              .slice(0, 3)
              .join(" ")
              .slice(0, 300);
            items.push({
              sourceItemId: currentHash,
              title: `Page updated: ${ctx.source.name}`,
              url,
              description: summary,
              organization: ctx.source.name,
              kind: "signal",
            });
            await ctx.state.set(key, { contentHash: currentHash });
          } else if (!previous) await ctx.state.set(key, { contentHash: currentHash });
          continue;
        }
        const scope = config.selector ? $(config.selector) : $.root();
        const anchors = scope.find("a[href]").toArray();
        for (const anchor of anchors) {
          if (items.length >= ctx.source.maxItemsPerRun) break;
          const href = $(anchor).attr("href");
          const title = text($(anchor).text());
          if (!href || title.length < 5) continue;
          const target = new URL(href, config.baseUrl ?? page.finalUrl).toString();
          if (!sameHost(target, page.finalUrl) || (matcher && !matcher.test(`${title} ${target}`)))
            continue;
          const itemKey = `watch:link:${hash(target)}`;
          if (await ctx.state.get(itemKey)) continue;
          let deadlineAt: string | undefined;
          const detail = await ctx.fetch(target, { connector: "watch" });
          if (detail.response.ok) deadlineAt = detectClosingDate(await detail.response.text());
          else
            errors.push({ url: target, stage: "fetch", message: `HTTP ${detail.response.status}` });
          await ctx.state.set(itemKey, { contentHash: hash(target) });
          items.push({
            sourceItemId: hash(target),
            title,
            url: target,
            deadlineAt,
            kind: "tender",
            organization: ctx.source.name,
          });
        }
      } catch (error) {
        errors.push({ url, stage: "fetch", message: (error as Error).message.slice(0, 300) });
      }
    }
    return { items, pages, errors, blocked };
  },
};
