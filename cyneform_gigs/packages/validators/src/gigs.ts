import { z } from "zod";
import { ContactsSchema, ELIGIBILITY_VALUES, LEAD_KINDS, LEAD_STATUSES } from "./sources";

export const GigQuerySchema = z.object({
  status: z.enum(LEAD_STATUSES).default("pending_review"),
  search: z.string().trim().max(100).optional(),
  sourceId: z.uuid().optional(),
  kind: z.enum(LEAD_KINDS).optional(),
  category: z.string().trim().max(60).optional(),
  eligibility: z.enum(ELIGIBILITY_VALUES).optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  closingWithinDays: z.coerce.number().int().min(1).max(365).optional(),
  includeStale: z
    .union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")])
    .default(false),
  sort: z.enum(["priority", "deadline", "posted", "score"]).default("priority"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(50),
});

export const GigItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  clientName: z.string().nullable(),
  venue: z.string().nullable(),
  location: z.string().nullable(),
  category: z.string().nullable(),
  budget: z.number().nullable(),
  currency: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  eventUrl: z.string(),
  contacts: ContactsSchema,
  status: z.enum(LEAD_STATUSES),
  sourceName: z.string().nullable(),
  createdAt: z.string(),
  publishedAt: z.string().nullable(),
  rejectReason: z.string().nullable(),
  claimedByMe: z.boolean(),
  claimExpiresAt: z.string().nullable(),
  kind: z.enum(LEAD_KINDS).default("event"),
  organization: z.string().nullable().default(null),
  postedAt: z.string().nullable().default(null),
  deadlineAt: z.string().nullable().default(null),
  budgetMin: z.number().nullable().default(null),
  budgetMax: z.number().nullable().default(null),
  budgetCurrency: z.string().nullable().default(null),
  locationText: z.string().nullable().default(null),
  countryCode: z.string().nullable().default(null),
  remote: z.enum(["yes", "no", "unknown"]).default("unknown"),
  eligibility: z.enum(ELIGIBILITY_VALUES).default("unknown"),
  applyUrl: z.string().nullable().default(null),
  relevanceScore: z.number().int().default(0),
  scoreReasons: z
    .array(z.object({ term: z.string(), points: z.number() }))
    .nullable()
    .default(null),
  priorityScore: z.number().int().default(0),
  categories: z.array(z.string()).nullable().default(null),
  sourceAttribution: z.string().nullable().default(null),
  attributionRequired: z.boolean().default(false),
  staleState: z.enum(["fresh", "aging", "stale", "closed"]).default("fresh"),
});

export const GigPageSchema = z.object({
  items: z.array(GigItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  counts: z.record(z.string(), z.number()),
});

export const ReviewGigsSchema = z
  .object({
    ids: z.array(z.uuid()).min(1).max(200),
    action: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(255).optional(),
  })
  .refine((v) => v.action !== "reject" || (v.reason?.length ?? 0) >= 3, {
    path: ["reason"],
    message: "Give a short reason",
  });

export const ReviewResultSchema = z.object({
  updated: z.number(),
  skipped: z.number(),
});

export const QuickAddSchema = z.object({
  url: z
    .url()
    .max(1000)
    .refine((url) => url.startsWith("https://"), "Use an https:// link"),
  title: z.string().trim().min(5).max(255),
  note: z.string().trim().max(20_000).optional(),
  deadlineAt: z.string().max(100).optional(),
  eventStartAt: z.string().max(100).optional(),
  kind: z.enum(LEAD_KINDS).default("job"),
  foundOn: z.string().trim().min(2).max(255),
});

export const ActiveClaimSchema = z.object({
  leadId: z.string(),
  title: z.string(),
  venue: z.string().nullable(),
  startsAt: z.string(),
  eventUrl: z.string(),
  claimedAt: z.string(),
  expiresAt: z.string(),
});
