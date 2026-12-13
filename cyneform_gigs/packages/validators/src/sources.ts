import { z } from "zod";

export const SOURCE_STRATEGIES = ["jsonld", "ical", "selectors", "browser", "adapter"] as const;
export const SOURCE_ADAPTERS = ["json-api"] as const;
export const SCHEDULE_PRESETS = {
  hourly: "0 * * * *",
  daily: "0 8 * * *",
  weekly: "0 8 * * 1",
} as const;
export const SOURCE_HEALTH = ["unknown", "healthy", "degraded", "failed", "blocked"] as const;
export const RUN_STATUSES = ["running", "success", "partial", "failed"] as const;
export const RUN_TRIGGERS = ["manual", "schedule", "email"] as const;
/** Spec statuses (new, claimed, outreach_sent, archived) plus the review step before publishing. */
export const LEAD_STATUSES = [
  "pending_review",
  "rejected",
  "new",
  "claimed",
  "outreach_sent",
  "archived",
  "expired",
] as const;
export const LEAD_KINDS = ["event", "tender", "freelance", "job", "signal"] as const;
export const ELIGIBILITY_VALUES = [
  "kenya",
  "east_africa",
  "africa",
  "worldwide",
  "restricted",
  "unknown",
] as const;
export const REMOTE_VALUES = ["yes", "no", "unknown"] as const;
export type SourceStrategy = (typeof SOURCE_STRATEGIES)[number];
export type SourceHealth = (typeof SOURCE_HEALTH)[number];
export type RunStatus = (typeof RUN_STATUSES)[number];
export type LeadStatus = (typeof LEAD_STATUSES)[number];

const HttpsUrl = z
  .url()
  .max(500)
  .refine((u) => u.startsWith("https://"), "Use an https:// link");
/** "css selector" or "css selector@attribute", e.g. "a.title@href" or "time@datetime". */
const Sel = z.string().trim().min(1).max(300);
const SelectorFields = z.object({
  title: Sel,
  link: Sel.optional(),
  date: Sel.optional(),
  venue: Sel.optional(),
  description: Sel.optional(),
  organizer: Sel.optional(),
  price: Sel.optional(),
  contact: Sel.optional(),
});
const Cron = z
  .string()
  .trim()
  .regex(/^\S+(\s+\S+){4}$/, "Use 5 fields, e.g. 0 8 * * *");
const Keywords = z.array(z.string().trim().min(2).max(40)).max(30);
const ConnectorConfigSchemas = {
  feed: z.object({
    urls: z.array(HttpsUrl).min(1).max(10),
    titleFilter: z.string().max(200).optional(),
    itemIdField: z.enum(["guid", "link"]).optional(),
    kind: z.enum(LEAD_KINDS).optional(),
    freshDays: z.number().int().min(1).max(365).optional(),
  }),
  api: z.object({
    collectContactEmail: z.boolean().optional(),
    request: z.object({
      url: HttpsUrl,
      method: z.literal("GET").optional(),
      query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
      headers: z.record(z.string(), z.string()).optional(),
      authSecret: z
        .string()
        .regex(/^HUNT_SECRET_[A-Z0-9_]+$/)
        .optional(),
    }),
    response: z.object({
      itemsPath: z.string(),
      map: z.record(z.string(), z.string()),
      nextCursorPath: z.string().optional(),
    }),
    paging: z
      .object({
        type: z.enum(["none", "page", "offset", "cursor"]).optional(),
        param: z.string().optional(),
        start: z.number().int().optional(),
        size: z.number().int().optional(),
        sizeParam: z.string().optional(),
        maxPages: z.number().int().min(1).max(100).optional(),
      })
      .optional(),
    defaults: z.record(z.string(), z.unknown()).optional(),
  }),
  ocds: z.object({
    url: HttpsUrl,
    format: z.enum(["jsonl.gz", "json"]),
    since: z.string().optional(),
    urlTemplate: z.string().max(1000).optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
  }),
  watch: z.object({
    urls: z.array(HttpsUrl).min(1).max(5),
    selector: z.string().optional(),
    mode: z.enum(["links", "text"]),
    linkFilter: z.string().optional(),
    baseUrl: HttpsUrl.optional(),
    browser: z.boolean().optional(),
  }),
  email: z.object({
    fromMatch: z.array(z.string().min(1)).min(1),
    subjectMatch: z.string().optional(),
    parser: z.enum(["generic", "upwork", "linkedin", "googlealerts", "commsradar", "freelancer"]),
  }),
  manual: z.object({}).optional(),
};

export const SourceConfigSchema = z.discriminatedUnion("strategy", [
  z.object({ strategy: z.literal("jsonld"), linkSelector: Sel.optional() }),
  z.object({ strategy: z.literal("ical") }),
  z.object({
    strategy: z.literal("selectors"),
    itemSelector: Sel,
    nextSelector: Sel.optional(),
    fields: SelectorFields,
  }),
  z.object({
    strategy: z.literal("browser"),
    itemSelector: Sel,
    nextSelector: Sel.optional(),
    waitFor: Sel.optional(),
    scrolls: z.number().int().min(0).max(10).default(0),
    fields: SelectorFields,
  }),
  z.object({
    strategy: z.literal("adapter"),
    adapter: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and dashes"),
    params: z
      .record(z.string().max(60), z.string().max(300))
      .refine((o) => Object.keys(o).length <= 20, "At most 20 settings")
      .default({}),
  }),
]);
export type SourceConfig = z.infer<typeof SourceConfigSchema>;

export const SourceInputSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    startUrls: z.array(HttpsUrl).min(1, "Add at least one link").max(10),
    category: z.string().trim().max(60).optional(),
    schedule: Cron.nullable(),
    includeKeywords: Keywords,
    excludeKeywords: Keywords,
    maxPages: z.number().int().min(1).max(500).optional(),
    connector: z
      .enum([
        "html",
        "jsonld",
        "ical",
        "browser",
        "adapter",
        "feed",
        "api",
        "ocds",
        "email",
        "watch",
        "manual",
      ])
      .optional(),
    connectorConfig: z.record(z.string(), z.unknown()).default({}),
    automationAllowed: z.enum(["yes", "no", "unknown"]).default("unknown"),
    minIntervalMinutes: z.number().int().min(1).max(525600).default(60),
    maxItemsPerRun: z.number().int().min(1).max(10000).default(200),
    staleAfterDays: z.number().int().min(1).max(365).default(14),
    defaultKind: z.enum(LEAD_KINDS).default("event"),
    defaultCategories: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    priorityWeight: z.number().int().min(-10).max(15).default(0),
    attributionText: z.string().trim().max(255).optional(),
    attributionRequired: z.boolean().default(false),
    termsUrl: HttpsUrl.optional(),
    enabled: z.boolean(),
    autoPublish: z.boolean(),
    tosChecked: z.boolean(),
    tosNote: z.string().trim().max(500).optional(),
    config: SourceConfigSchema,
  })
  .refine((v) => !v.enabled || v.tosChecked, {
    path: ["tosChecked"],
    message: "Confirm you checked the site’s terms and robots.txt before enabling",
  })
  .refine((v) => !v.enabled || !v.schedule || (v.automationAllowed === "yes" && v.tosChecked), {
    path: ["automationAllowed"],
    message: "Terms not confirmed for this source",
  })
  .refine(
    (v) => !["manual", "email", "ocds"].includes(v.connector ?? "") || (!v.enabled && !v.schedule),
    {
      path: ["schedule"],
      message: "This connector is manual or backfill only and cannot be scheduled",
    },
  )
  .superRefine((v, ctx) => {
    if (v.connector && v.connector in ConnectorConfigSchemas) {
      const schema = ConnectorConfigSchemas[v.connector as keyof typeof ConnectorConfigSchemas];
      const parsed = schema.safeParse(v.connectorConfig);
      if (!parsed.success) {
        for (const issue of parsed.error.issues)
          ctx.addIssue({
            code: "custom",
            path: ["connectorConfig", ...issue.path],
            message: issue.message,
          });
      }
    }
    if (v.connector === "email" || v.connector === "manual") return;
    const blocked = [
      "reddit.com",
      "upwork.com",
      "linkedin.com",
      "facebook.com",
      "instagram.com",
      "x.com",
      "twitter.com",
      "fiverr.com",
    ];
    for (const value of v.startUrls) {
      const hostname = new URL(value).hostname.toLowerCase();
      if (blocked.some((host) => hostname === host || hostname.endsWith(`.${host}`))) {
        ctx.addIssue({
          code: "custom",
          path: ["startUrls"],
          message: "Use email alerts or Quick Add for this site",
        });
        break;
      }
    }
  });

export const SourceItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  startUrls: z.array(z.string()),
  category: z.string().nullable(),
  schedule: z.string().nullable(),
  nextRunAt: z.string().nullable(),
  includeKeywords: z.array(z.string()),
  excludeKeywords: z.array(z.string()),
  maxPages: z.number().nullable(),
  enabled: z.boolean(),
  autoPublish: z.boolean(),
  health: z.enum(SOURCE_HEALTH),
  lastRunAt: z.string().nullable(),
  tosCheckedAt: z.string().nullable(),
  tosNote: z.string().nullable(),
  config: SourceConfigSchema,
  connector: z.enum([
    "html",
    "jsonld",
    "ical",
    "browser",
    "adapter",
    "feed",
    "api",
    "ocds",
    "email",
    "watch",
    "manual",
  ]),
  connectorConfig: z.record(z.string(), z.unknown()),
  automationAllowed: z.enum(["yes", "no", "unknown"]).default("unknown"),
  minIntervalMinutes: z.number().int().default(60),
  maxItemsPerRun: z.number().int().default(200),
  staleAfterDays: z.number().int().default(14),
  defaultKind: z.enum(LEAD_KINDS).default("event"),
  defaultCategories: z.array(z.string()).nullable().default(null),
  priorityWeight: z.number().int().default(0),
  attributionText: z.string().nullable().default(null),
  attributionRequired: z.boolean().default(false),
  termsUrl: z.string().nullable().default(null),
});

export const RunItemSchema = z.object({
  id: z.string(),
  sourceId: z.string(),
  sourceName: z.string().nullable(),
  trigger: z.enum(RUN_TRIGGERS),
  status: z.enum(RUN_STATUSES),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  pages: z.number(),
  found: z.number(),
  added: z.number(),
  duplicates: z.number(),
  rejected: z.number(),
  errorCount: z.number(),
});
export const RunDetailSchema = RunItemSchema.extend({
  errors: z.array(
    z.object({
      url: z.string().nullable(),
      stage: z.string(),
      message: z.string(),
    }),
  ),
});
export const RunQuerySchema = z.object({
  sourceId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const AcknowledgeTermsSchema = z.object({
  termsUrl: HttpsUrl,
  automationAllowed: z.enum(["yes", "no", "unknown"]),
  confirmedAutomationAllowed: z.literal(true),
});

export const PreviewResultSchema = z.object({
  pages: z.number(),
  blocked: z.boolean(),
  acceptedTotal: z.number(),
  accepted: z.array(
    z.object({
      title: z.string(),
      startsAt: z.string(),
      venue: z.string().nullable(),
      url: z.string(),
    }),
  ),
  rejectedTotal: z.number(),
  rejected: z.array(z.object({ title: z.string(), reason: z.string() })),
  errors: z.array(z.object({ url: z.string(), stage: z.string(), message: z.string() })),
  scored: z
    .array(
      z.object({
        title: z.string(),
        kind: z.enum(LEAD_KINDS),
        score: z.number(),
        accepted: z.boolean(),
        reason: z.string().nullable(),
        categories: z.array(z.string()),
      }),
    )
    .optional(),
});

export const ContactsSchema = z.object({
  emails: z.array(z.string()),
  phones: z.array(z.string()),
  handles: z.array(z.string()),
  websites: z.array(z.string()),
});

/** One extracted gig after normalisation. Anything that fails this is rejected, never stored. */
export const GigDraftSchema = z.object({
  title: z.string().min(3).max(255),
  description: z.string().max(5000).nullable(),
  clientName: z.string().max(255).nullable(),
  venue: z.string().max(255).nullable(),
  location: z.string().max(255).nullable(),
  category: z.string().max(60).nullable(),
  budget: z.number().nonnegative().nullable(),
  currency: z.string().length(3).nullable(),
  startsAt: z.date(),
  endsAt: z.date().nullable(),
  eventUrl: z.url().max(500),
  contacts: ContactsSchema,
});
export type GigDraft = z.infer<typeof GigDraftSchema>;
