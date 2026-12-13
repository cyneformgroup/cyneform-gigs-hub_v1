import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import type { Connector, ConnectorContext, ConnectorResult } from "./types";

export const FeedConfigSchema = z.object({
  urls: z.array(z.url()).min(1).max(10),
  titleFilter: z.string().max(200).optional(),
  itemIdField: z.enum(["guid", "link"]).default("guid"),
  kind: z.enum(["event", "tender", "freelance", "job", "signal"]).optional(),
  freshDays: z.number().int().min(1).max(365).optional(),
});
export type FeedConfig = z.infer<typeof FeedConfigSchema>;

const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  trimValues: true,
  parseTagValue: false,
  processEntities: true,
});
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v).trim() : undefined;
const first = (...v: unknown[]) => v.map(str).find((x) => x) ?? undefined;
export function parseFeedXml(
  xml: string,
  options: { itemIdField?: "guid" | "link"; kind?: FeedConfig["kind"]; titleFilter?: string } = {},
) {
  const root = obj(parser.parse(xml));
  const rss = obj(obj(root.rss).channel);
  const rdf = obj(root.RDF ?? root.rdf);
  const atom = obj(root.feed);
  const entries = arr(rss.item ?? rdf.item ?? atom.entry);
  const filter = options.titleFilter?.toLowerCase();
  return entries.flatMap((entry): import("../types").RawOpportunity[] => {
    const item = obj(entry);
    const links = arr(item.link).map((x) =>
      typeof x === "string" ? x : first(obj(x)["@_href"], obj(x)["@_href"]),
    );
    const link = first(...links, item.link, item.guid, item.id);
    const title = first(item.title);
    const description = first(
      item["content:encoded"],
      item.content,
      item.description,
      item.summary,
    );
    const descriptionText = (description ?? "")
      .replace(/<[^>]*>/g, " ")
      .trim()
      .toLowerCase();
    const matchesFilter =
      !filter ||
      (filter === "seeking freelancer"
        ? descriptionText.startsWith("seeking freelancer")
        : `${title} ${description ?? ""}`.toLowerCase().includes(filter));
    if (!title || !link || !matchesFilter) return [];
    const category = arr(item.category)
      .map((x) => (typeof x === "object" ? first(obj(x)["#text"]) : str(x)))
      .filter((x): x is string => !!x);
    const date = first(item.pubDate, item.updated, item.published, item.date, item["dc:date"]);
    const id = options.itemIdField === "link" ? link : first(item.guid, item.id, link);
    return [
      {
        sourceItemId: id,
        title,
        url: link,
        description,
        organization: first(
          obj(item.author).name,
          item.author,
          obj(item.creator).name,
          item.creator,
        ),
        postedAt: date,
        tags: category,
        kind: options.kind,
      },
    ];
  });
}

export const feedConnector: Connector<FeedConfig> = {
  id: "feed",
  configSchema: FeedConfigSchema,
  async run(ctx: ConnectorContext, config: FeedConfig): Promise<ConnectorResult> {
    const items: ConnectorResult["items"] = [];
    const errors: ConnectorResult["errors"] = [];
    let pages = 0;
    let blocked = false;
    for (const url of config.urls) {
      if (items.length >= ctx.source.maxItemsPerRun || pages >= ctx.maxPages) break;
      const key = `feed:${url}`;
      const previous = await ctx.state.get(key);
      try {
        const result = await ctx.fetch(url, {
          connector: "feed",
          etag: previous?.etag,
          lastModified: previous?.lastModified,
        });
        if (result.blocked || result.blockedByRobots) {
          blocked = result.blocked;
          errors.push({
            url,
            stage: result.blockedByRobots ? "robots" : "fetch",
            message: result.response.statusText || `HTTP ${result.response.status}`,
          });
          continue;
        }
        if (result.response.status === 304) continue;
        if (!result.response.ok) {
          errors.push({ url, stage: "fetch", message: `HTTP ${result.response.status}` });
          continue;
        }
        const xml = await result.response.text();
        const parsed = parseFeedXml(xml, config);
        pages++;
        items.push(...parsed.slice(0, ctx.source.maxItemsPerRun - items.length));
        await ctx.state.set(key, {
          etag: result.response.headers.get("etag"),
          lastModified: result.response.headers.get("last-modified"),
        });
      } catch (error) {
        errors.push({ url, stage: "parse", message: (error as Error).message.slice(0, 300) });
      }
    }
    return { items, pages, errors, blocked };
  },
};
