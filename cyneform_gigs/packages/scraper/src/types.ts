import type { GigDraft, SourceConfig } from "@cyneform/validators";

export type SourceSpec = {
  startUrls: string[];
  config: SourceConfig;
  category: string | null;
  include: string[];
  exclude: string[];
};
export type Tuning = {
  maxPages: number;
  delayMs: number;
  concurrency: number;
  timeoutS: number;
  retries: number;
  windowDays: number;
  userAgent: string;
  onPage?: (pages: number, found: number) => void;
};
export type CrawlError = {
  url: string;
  stage: "robots" | "fetch" | "parse";
  message: string;
};
export type Found = { gig: GigDraft; fingerprint: string; ownUrl: boolean };

export type LeadKind = "event" | "tender" | "freelance" | "job" | "signal";
export type Eligibility =
  | "kenya"
  | "east_africa"
  | "africa"
  | "worldwide"
  | "restricted"
  | "unknown";
export type RemoteValue = "yes" | "no" | "unknown";

export interface RawOpportunity {
  sourceItemId?: string;
  title?: string;
  url?: string;
  applyUrl?: string;
  description?: string;
  organization?: string;
  postedAt?: string | Date;
  deadlineAt?: string | Date;
  eventStartAt?: string | Date;
  location?: string;
  countryCode?: string;
  remote?: boolean | RemoteValue;
  budget?: { min?: number; max?: number; currency?: string; text?: string };
  referenceNo?: string;
  tags?: string[];
  contactEmail?: string;
  kind?: LeadKind;
  employmentType?: string;
  raw?: unknown;
}

export interface ServiceTerm {
  category: string;
  term: string;
  kind: "phrase" | "word" | "negative";
  weight: number;
  active?: boolean;
}

export interface OpportunitySourceDefaults {
  sourceUrl: string;
  name?: string;
  defaultKind?: LeadKind;
  defaultCategories?: string[];
  priorityWeight?: number;
  attributionText?: string | null;
  allowHttp?: boolean;
}

export interface NormalizedOpportunity {
  sourceItemId: string | null;
  title: string;
  url: string;
  applyUrl: string | null;
  description: string | null;
  organization: string | null;
  postedAt: Date | null;
  deadlineAt: Date | null;
  eventStartAt: Date | null;
  kind: LeadKind;
  locationText: string | null;
  countryCode: string | null;
  remote: RemoteValue;
  eligibility: Eligibility;
  budgetMin: number | null;
  budgetMax: number | null;
  budgetCurrency: string | null;
  referenceNo: string | null;
  contactEmail: string | null;
  categories: string[];
  sourceAttribution: string | null;
  relevanceScore: number;
  scoreReasons: Array<{ term: string; points: number }>;
  fingerprint: string;
  priorityScore: number;
  staleState: "fresh" | "aging" | "stale" | "closed";
}
