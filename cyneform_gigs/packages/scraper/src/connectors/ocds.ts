import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import { z } from "zod";
import type { RawOpportunity } from "../types";
import type { Connector, ConnectorContext, ConnectorResult } from "./types";

export const OcdsConfigSchema = z.object({
  url: z.url(),
  format: z.enum(["jsonl.gz", "json"]),
  since: z.string().optional(),
  urlTemplate: z.string().max(1000).optional(),
  filters: z
    .object({
      buyerNameIncludes: z.array(z.string()).optional(),
      titleIncludes: z.array(z.string()).optional(),
      categories: z.array(z.string()).optional(),
      minValue: z.number().optional(),
    })
    .optional(),
});
export type OcdsConfig = z.infer<typeof OcdsConfigSchema>;
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const string = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : undefined;
const date = (value: string | undefined, fallback?: string) => value ?? fallback;

export function mapOcdsRelease(value: unknown, config: OcdsConfig): RawOpportunity | null {
  const release = obj(value);
  const tender = obj(release.tender);
  const buyer = obj(release.buyer);
  const period = obj(tender.tenderPeriod);
  const valueObj = obj(tender.value);
  const docs = Array.isArray(tender.documents) ? tender.documents : [];
  const docUrl = string(obj(docs[0]).url);
  const tenderId = string(tender.id);
  const fallbackUrl =
    config.urlTemplate && tenderId
      ? config.urlTemplate.replace("{id}", encodeURIComponent(tenderId))
      : undefined;
  const url = docUrl ?? fallbackUrl;
  const title = string(tender.title);
  if (!url || !title) return null;
  const categories = Array.isArray(tender.mainProcurementCategory)
    ? tender.mainProcurementCategory.map(String)
    : [];
  const buyerName = string(buyer.name);
  const amount = typeof valueObj.amount === "number" ? valueObj.amount : undefined;
  const currency = string(valueObj.currency);
  const postedAt = date(string(period.startDate), string(release.date));
  const minDate = config.since ? Date.parse(config.since) : Date.now() - 90 * 86_400_000;
  if (postedAt && Date.parse(postedAt) < minDate) return null;
  const filters = config.filters;
  const includes = (list: string[] | undefined, hay: string) =>
    !list?.length || list.some((x) => hay.toLowerCase().includes(x.toLowerCase()));
  if (
    !includes(filters?.buyerNameIncludes, buyerName ?? "") ||
    !includes(filters?.titleIncludes, title)
  )
    return null;
  if (filters?.categories?.length && !filters.categories.some((x) => categories.includes(x)))
    return null;
  if (filters?.minValue != null && (amount ?? 0) < filters.minValue) return null;
  return {
    sourceItemId: string(release.ocid) ?? string(release.id),
    title,
    url,
    description: string(tender.description),
    organization: buyerName,
    postedAt,
    deadlineAt: string(period.endDate),
    countryCode: "KE",
    kind: "tender",
    referenceNo: string(release.ocid) ?? tenderId,
    budget: amount != null ? { min: amount, max: amount, currency } : undefined,
    tags: categories,
  };
}

export const ocdsConnector: Connector<OcdsConfig> = {
  id: "ocds",
  configSchema: OcdsConfigSchema,
  async run(ctx: ConnectorContext, config: OcdsConfig): Promise<ConnectorResult> {
    const items: RawOpportunity[] = [];
    const errors: ConnectorResult["errors"] = [];
    try {
      const response = await ctx.fetch(config.url, {
        connector: "ocds",
        streaming: config.format === "jsonl.gz",
      });
      if (!response.response.ok)
        return {
          items,
          pages: 0,
          errors: [
            { url: config.url, stage: "fetch", message: `HTTP ${response.response.status}` },
          ],
          blocked: response.blocked,
        };
      if (config.format === "jsonl.gz") {
        if (!response.response.body)
          return {
            items,
            pages: 0,
            errors: [{ url: config.url, stage: "parse", message: "OCDS response body was empty" }],
            blocked: false,
          };
        const input = Readable.fromWeb(
          response.response.body as unknown as import("node:stream/web").ReadableStream<Uint8Array>,
        );
        const lines = createInterface({ input: input.pipe(createGunzip()), crlfDelay: Infinity });
        for await (const line of lines) {
          if (!line.trim()) continue;
          try {
            const item = mapOcdsRelease(JSON.parse(line), config);
            if (item) items.push(item);
          } catch (error) {
            errors.push({
              url: config.url,
              stage: "parse",
              message: (error as Error).message.slice(0, 200),
            });
          }
          if (items.length >= ctx.source.maxItemsPerRun) break;
        }
      } else {
        const payload = (await response.response.json()) as unknown;
        const releases = Array.isArray(payload)
          ? payload
          : Array.isArray(obj(payload).releases)
            ? (obj(payload).releases as unknown[])
            : [];
        for (const release of releases) {
          const item = mapOcdsRelease(release, config);
          if (item) items.push(item);
          if (items.length >= ctx.source.maxItemsPerRun) break;
        }
      }
      return { items, pages: 1, errors, blocked: response.blocked };
    } catch (error) {
      errors.push({
        url: config.url,
        stage: "parse",
        message: (error as Error).message.slice(0, 300),
      });
      return { items, pages: 0, errors, blocked: false };
    }
  },
};
