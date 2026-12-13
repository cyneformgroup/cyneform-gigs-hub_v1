import { z } from "zod";
import type { RawOpportunity } from "../types";
import type { Connector, ConnectorContext, ConnectorResult } from "./types";

const Secret = z.string().max(500);
export const ApiConfigSchema = z.object({
  /** Some source licenses prohibit collecting contact details from their listings. */
  collectContactEmail: z.boolean().optional(),
  request: z.object({
    url: z.url(),
    method: z.literal("GET").default("GET"),
    query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
    headers: z.record(z.string(), Secret).default({}),
    authSecret: z
      .string()
      .regex(/^HUNT_SECRET_[A-Z0-9_]+$/)
      .optional(),
  }),
  response: z.object({
    itemsPath: z.string().max(200).default(""),
    map: z.record(z.string(), z.string().max(500)),
    nextCursorPath: z.string().max(200).optional(),
  }),
  paging: z
    .object({
      type: z.enum(["none", "page", "offset", "cursor"]).default("none"),
      param: z.string().max(100).default("page"),
      start: z.number().int().default(1),
      size: z.number().int().min(1).max(1000).default(100),
      sizeParam: z.string().max(100).optional(),
      maxPages: z.number().int().min(1).max(100).default(1),
    })
    .default({ type: "none", param: "page", start: 1, size: 100, maxPages: 1 }),
  defaults: z.record(z.string(), z.unknown()).default({}),
});
export type ApiConfig = z.infer<typeof ApiConfigSchema>;
export function getPath(value: unknown, path: string): unknown {
  if (!path) return value;
  return path.split(".").reduce<unknown>((current, key) => {
    if (Array.isArray(current) && /^\d+$/.test(key)) return current[Number(key)];
    if (current && typeof current === "object") return (current as Record<string, unknown>)[key];
    return undefined;
  }, value);
}
function mapped(item: unknown, mapping: string): unknown {
  if (mapping.startsWith("const:")) return mapping.slice(6);
  if (mapping.startsWith("join:"))
    return mapping
      .slice(5)
      .split(",")
      .map((p) => getPath(item, p.trim()))
      .filter((v) => v != null)
      .map(String)
      .join(" ");
  return getPath(item, mapping);
}
function scalar(value: unknown): string | undefined {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim() || undefined
    : undefined;
}
export function mapApiItem(
  item: unknown,
  config: ApiConfig,
  index: number,
): { item?: RawOpportunity; error?: string } {
  const raw: Record<string, unknown> = { ...config.defaults };
  for (const [key, path] of Object.entries(config.response.map)) raw[key] = mapped(item, path);
  const title = scalar(raw.title);
  const url = scalar(raw.url);
  if (!title || !url)
    return {
      error: `mapping_error item ${index}: required title or url mapping returned no value`,
    };
  const budget = {
    min: typeof raw["budget.min"] === "number" ? raw["budget.min"] : undefined,
    max: typeof raw["budget.max"] === "number" ? raw["budget.max"] : undefined,
    currency: scalar(raw["budget.currency"]),
    text: scalar(raw["budget.text"]),
  };
  const out: RawOpportunity = {
    sourceItemId: scalar(raw.sourceItemId),
    title,
    url,
    applyUrl: scalar(raw.applyUrl),
    description: scalar(raw.description),
    organization: scalar(raw.organization),
    postedAt: raw.postedAt as string | Date | undefined,
    deadlineAt: raw.deadlineAt as string | Date | undefined,
    eventStartAt: raw.eventStartAt as string | Date | undefined,
    location: scalar(raw.location),
    countryCode: scalar(raw.countryCode),
    remote:
      raw.remote === true || raw.remote === false
        ? raw.remote
        : (scalar(raw.remote) as RawOpportunity["remote"]),
    budget: Object.values(budget).some((v) => v !== undefined) ? budget : undefined,
    referenceNo: scalar(raw.referenceNo),
    tags: Array.isArray(raw.tags)
      ? raw.tags.map(String)
      : scalar(raw.tags)
          ?.split(",")
          .map((x) => x.trim()),
    contactEmail: scalar(raw.contactEmail),
    kind: scalar(raw.kind) as RawOpportunity["kind"],
    employmentType: scalar(raw.employmentType),
  };
  return { item: out };
}
function resolveSecrets(value: string): string {
  return value.replace(/\$\{SECRET:([A-Z0-9_]+)\}/g, (_whole, name: string) => {
    if (!name.startsWith("HUNT_SECRET_"))
      throw new Error("Only HUNT_SECRET_* environment variables may be used in API headers");
    const secret = process.env[name];
    if (!secret) throw new Error(`Missing configured API secret: ${name}`);
    return secret;
  });
}

export const apiConnector: Connector<ApiConfig> = {
  id: "api",
  configSchema: ApiConfigSchema,
  async run(ctx: ConnectorContext, config: ApiConfig): Promise<ConnectorResult> {
    const items: RawOpportunity[] = [];
    const errors: ConnectorResult["errors"] = [];
    let cursor: string | undefined;
    let pages = 0;
    let blocked = false;
    const maximum = Math.min(ctx.maxPages, config.paging.maxPages);
    const query = new URL(config.request.url);
    for (const [key, value] of Object.entries(config.request.query))
      query.searchParams.set(key, String(value));
    const headers = Object.fromEntries(
      Object.entries(config.request.headers).map(([k, v]) => [k, resolveSecrets(v)]),
    );
    if (config.request.authSecret) {
      const secret = process.env[config.request.authSecret];
      if (!secret)
        return {
          items,
          pages,
          errors: [
            {
              url: query.toString(),
              stage: "parse",
              message: `Missing configured API secret: ${config.request.authSecret}`,
            },
          ],
          blocked,
        };
      headers.authorization = `Bearer ${secret}`;
    }
    while (pages < maximum && items.length < ctx.source.maxItemsPerRun) {
      if (ctx.signal?.aborted) break;
      const pageUrl = new URL(query);
      if (config.paging.sizeParam)
        pageUrl.searchParams.set(config.paging.sizeParam, String(config.paging.size));
      if (config.paging.type === "page")
        pageUrl.searchParams.set(config.paging.param, String(config.paging.start + pages));
      else if (config.paging.type === "offset")
        pageUrl.searchParams.set(
          config.paging.param,
          String(config.paging.start + pages * config.paging.size),
        );
      else if (config.paging.type === "cursor" && cursor)
        pageUrl.searchParams.set(config.paging.param, cursor);
      try {
        const result = await ctx.fetch(pageUrl.toString(), { connector: "api", headers });
        if (result.blocked || result.blockedByRobots) {
          blocked = result.blocked;
          errors.push({
            url: pageUrl.toString(),
            stage: result.blockedByRobots ? "robots" : "fetch",
            message: result.response.statusText || `HTTP ${result.response.status}`,
          });
          break;
        }
        if (!result.response.ok) {
          errors.push({
            url: pageUrl.toString(),
            stage: "fetch",
            message: `HTTP ${result.response.status}`,
          });
          break;
        }
        const payload = (await result.response.json()) as unknown;
        const found = getPath(payload, config.response.itemsPath);
        if (!Array.isArray(found)) {
          errors.push({
            url: pageUrl.toString(),
            stage: "parse",
            message: "mapping_error: itemsPath did not return an array",
          });
          break;
        }
        pages++;
        for (const [index, raw] of found.entries()) {
          const mappedResult = mapApiItem(raw, config, index);
          if (mappedResult.item) items.push(mappedResult.item);
          else
            errors.push({
              url: pageUrl.toString(),
              stage: "parse",
              message: mappedResult.error ?? "mapping_error",
            });
          if (items.length >= ctx.source.maxItemsPerRun) break;
        }
        cursor = scalar(getPath(payload, config.response.nextCursorPath ?? ""));
        if (
          config.paging.type === "none" ||
          (config.paging.type === "cursor" && !cursor) ||
          found.length === 0
        )
          break;
      } catch (error) {
        errors.push({
          url: pageUrl.toString(),
          stage: "parse",
          message: (error as Error).message.slice(0, 300),
        });
        break;
      }
    }
    return { items, pages, errors, blocked };
  },
};
