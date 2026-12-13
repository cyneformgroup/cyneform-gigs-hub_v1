import type { HuntFetchOptions, HuntFetchResult } from "../hunt-http";
import type { RawOpportunity } from "../types";

export type ConnectorId = "feed" | "api" | "ocds" | "watch";
export type ConnectorError = { url: string; stage: "fetch" | "parse" | "robots"; message: string };
export interface ConnectorResult {
  items: RawOpportunity[];
  pages: number;
  errors: ConnectorError[];
  blocked: boolean;
}
export interface ConnectorStateRecord {
  contentHash?: string | null;
  etag?: string | null;
  lastModified?: string | null;
  cursor?: string | null;
  updatedAt?: Date;
}
export interface ConnectorContext {
  source: {
    id: string;
    name: string;
    startUrls: string[];
    config: Record<string, unknown>;
    maxItemsPerRun: number;
  };
  fetch(url: string, options: HuntFetchOptions): Promise<HuntFetchResult>;
  state: {
    get(itemKey: string): Promise<ConnectorStateRecord | null>;
    set(itemKey: string, value: ConnectorStateRecord): Promise<void>;
  };
  signal?: AbortSignal;
  maxPages: number;
}
export interface Connector<C = unknown> {
  id: ConnectorId;
  configSchema: { parse(value: unknown): C };
  run(ctx: ConnectorContext, config: C): Promise<ConnectorResult>;
}
