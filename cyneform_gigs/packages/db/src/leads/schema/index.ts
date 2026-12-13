import type { LeadStatus, RunStatus, SourceHealth, SourceStrategy } from "@cyneform/types";
import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  datetime,
  decimal,
  index,
  int,
  json,
  mediumtext,
  mysqlTable,
  smallint,
  text,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { newId } from "../../columns";

const pk = () => char("id", { length: 36 }).primaryKey().$defaultFn(newId);
const ref = (name: string) => char(name, { length: 36 });
const opt = (name: string) => datetime(name, { fsp: 3 });
const created = () =>
  datetime("created_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`);
const updated = () =>
  datetime("updated_at", { fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date());

export const leadSources = mysqlTable("lead_sources", {
  id: pk(),
  name: varchar("name", { length: 120 }).notNull(),
  startUrls: text("start_urls").notNull(), // JSON array
  strategy: varchar("strategy", { length: 12 }).$type<SourceStrategy>().notNull(),
  config: text("config").notNull(), // JSON, validated by SourceConfigSchema
  connector: varchar("connector", { length: 16 }).notNull().default("html"),
  connectorConfig: json("connector_config").$type<Record<string, unknown>>().notNull().default({}),
  defaultKind: varchar("default_kind", { length: 16 }).notNull().default("event"),
  defaultCategories: json("default_categories").$type<string[] | null>(),
  priorityWeight: int("priority_weight").notNull().default(0),
  attributionText: varchar("attribution_text", { length: 255 }),
  attributionRequired: boolean("attribution_required").notNull().default(false),
  termsUrl: varchar("terms_url", { length: 500 }),
  termsCheckedBy: ref("terms_checked_by"),
  automationAllowed: varchar("automation_allowed", { length: 8 }).notNull().default("unknown"),
  minIntervalMinutes: int("min_interval_minutes").notNull().default(60),
  maxItemsPerRun: int("max_items_per_run").notNull().default(200),
  staleAfterDays: int("stale_after_days").notNull().default(14),
  lastSuccessAt: opt("last_success_at"),
  lastError: text("last_error"),
  filters: text("filters").notNull(), // JSON {include, exclude}
  category: varchar("category", { length: 60 }),
  maxPages: int("max_pages"),
  schedule: varchar("schedule", { length: 60 }), // cron, null = manual only
  enabled: boolean("enabled").notNull().default(true),
  autoPublish: boolean("auto_publish").notNull().default(false),
  health: varchar("health", { length: 12 }).$type<SourceHealth>().notNull().default("unknown"),
  lastRunAt: opt("last_run_at"),
  tosCheckedAt: opt("tos_checked_at"),
  tosNote: varchar("tos_note", { length: 500 }),
  createdBy: ref("created_by"),
  createdAt: created(),
  updatedAt: updated(),
  deletedAt: opt("deleted_at"),
});

export const harvestRuns = mysqlTable(
  "harvest_runs",
  {
    id: pk(),
    sourceId: ref("source_id").notNull(),
    trigger: varchar("trigger_type", { length: 10 })
      .$type<"schedule" | "manual" | "email">()
      .notNull(),
    status: varchar("status", { length: 10 }).$type<RunStatus>().notNull(),
    startedBy: ref("started_by"),
    startedAt: datetime("started_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    finishedAt: opt("finished_at"),
    pages: int("pages").notNull().default(0),
    found: int("found").notNull().default(0),
    added: int("added").notNull().default(0),
    duplicates: int("duplicates").notNull().default(0),
    rejected: int("rejected").notNull().default(0),
    errorCount: int("error_count").notNull().default(0),
    stats: json("stats").$type<Record<string, unknown> | null>(),
  },
  (t) => [index("harvest_runs_source_idx").on(t.sourceId, t.startedAt)],
);

export const harvestRunErrors = mysqlTable(
  "harvest_run_errors",
  {
    id: pk(),
    runId: ref("run_id").notNull(),
    url: varchar("url", { length: 500 }),
    stage: varchar("stage", { length: 20 }).notNull(),
    message: varchar("message", { length: 500 }).notNull(),
    createdAt: created(),
  },
  (t) => [index("harvest_errors_run_idx").on(t.runId)],
);

export const leads = mysqlTable(
  "leads",
  {
    id: pk(),
    sourceId: ref("source_id"),
    runId: ref("run_id"),
    title: varchar("title", { length: 255 }).notNull(), // spec: event_name
    description: mediumtext("description"),
    kind: varchar("kind", { length: 16 }).notNull().default("event"),
    organization: varchar("organization", { length: 255 }),
    postedAt: opt("posted_at"),
    deadlineAt: opt("deadline_at"),
    eventStartAt: opt("event_start_at"),
    budgetMin: decimal("budget_min", { precision: 14, scale: 2, mode: "number" }),
    budgetMax: decimal("budget_max", { precision: 14, scale: 2, mode: "number" }),
    budgetCurrency: char("budget_currency", { length: 3 }),
    locationText: varchar("location_text", { length: 255 }),
    countryCode: char("country_code", { length: 2 }),
    remote: varchar("remote", { length: 8 }).notNull().default("unknown"),
    eligibility: varchar("eligibility", { length: 16 }).notNull().default("unknown"),
    applyUrl: varchar("apply_url", { length: 1000 }),
    contactEmail: varchar("contact_email", { length: 255 }),
    referenceNo: varchar("reference_no", { length: 120 }),
    categories: json("categories").$type<string[] | null>(),
    relevanceScore: tinyint("relevance_score", { unsigned: true }).notNull().default(0),
    scoreReasons: json("score_reasons").$type<Array<{ term: string; points: number }> | null>(),
    priorityScore: smallint("priority_score", { unsigned: true }).notNull().default(0),
    sourceAttribution: varchar("source_attribution", { length: 255 }),
    sourceItemId: varchar("source_item_id", { length: 255 }),
    firstSeenAt: datetime("first_seen_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    lastSeenAt: datetime("last_seen_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    closedAt: opt("closed_at"),
    staleState: varchar("stale_state", { length: 8 }).notNull().default("fresh"),
    clientName: varchar("client_name", { length: 255 }),
    venue: varchar("venue", { length: 255 }),
    location: varchar("location", { length: 255 }),
    category: varchar("category", { length: 60 }),
    budget: decimal("budget", { precision: 12, scale: 2, mode: "number" }),
    currency: char("currency", { length: 3 }),
    startsAt: datetime("starts_at", { fsp: 3 }), // legacy event date; null for non-events
    endsAt: opt("ends_at"),
    eventUrl: varchar("event_url", { length: 1000 }).notNull(),
    fingerprint: char("fingerprint", { length: 64 }).notNull().unique(),
    contacts: text("contacts").notNull(), // JSON
    status: varchar("status", { length: 20 })
      .$type<LeadStatus>()
      .notNull()
      .default("pending_review"),
    publishedAt: opt("published_at"),
    reviewedBy: ref("reviewed_by"),
    reviewedAt: opt("reviewed_at"),
    rejectReason: varchar("reject_reason", { length: 255 }),
    claimedBy: ref("claimed_by"),
    claimedAt: opt("claimed_at"),
    outreachSentAt: opt("outreach_sent_at"),
    outreachChannels: text("outreach_channels"),
    outreachNotes: text("outreach_notes"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("leads_status_idx").on(t.status, t.startsAt),
    index("leads_kind_status_idx").on(t.kind, t.status),
    index("leads_deadline_idx").on(t.deadlineAt),
    index("leads_priority_idx").on(t.priorityScore),
    index("leads_last_seen_idx").on(t.lastSeenAt),
    uniqueIndex("leads_source_item_uidx").on(t.sourceId, t.sourceItemId),
    index("leads_source_idx").on(t.sourceId),
  ],
);

export const sourceItemState = mysqlTable(
  "source_item_state",
  {
    sourceId: char("source_id", { length: 36 }).notNull(),
    itemKey: varchar("item_key", { length: 255 }).notNull(),
    contentHash: char("content_hash", { length: 64 }),
    etag: varchar("etag", { length: 255 }),
    lastModified: varchar("last_modified", { length: 100 }),
    cursor: text("cursor"),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("source_item_state_pk").on(t.sourceId, t.itemKey)],
);

export const leadEvents = mysqlTable(
  "lead_events",
  {
    id: pk(),
    leadId: ref("lead_id").notNull(),
    type: varchar("type", { length: 24 }).notNull(),
    data: json("data").$type<Record<string, unknown> | null>(),
    createdAt: created(),
  },
  (t) => [index("lead_events_lead_idx").on(t.leadId, t.createdAt)],
);

export const serviceTerms = mysqlTable(
  "service_terms",
  {
    id: pk(),
    category: varchar("category", { length: 40 }).notNull(),
    term: varchar("term", { length: 120 }).notNull(),
    kind: varchar("kind", { length: 12 }).notNull(),
    weight: int("weight").notNull(),
    active: boolean("active").notNull().default(true),
    createdBy: ref("created_by"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("service_terms_active_idx").on(t.active, t.category)],
);

export const leadSourceLinks = mysqlTable(
  "lead_source_links",
  {
    leadId: ref("lead_id").notNull(),
    sourceId: ref("source_id").notNull(),
    url: varchar("url", { length: 1000 }).notNull(),
    seenAt: datetime("seen_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("lead_source_links_pk").on(t.leadId, t.sourceId),
    index("lead_source_links_source_idx").on(t.sourceId),
  ],
);

export const leadClaims = mysqlTable(
  "lead_claims",
  {
    leadId: char("lead_id", { length: 36 }).primaryKey(),
    userId: ref("user_id").notNull(),
    claimedAt: datetime("claim_time", { fsp: 3 }).notNull(),
    expiresAt: datetime("expires_at", { fsp: 3 }).notNull(),
  },
  (t) => [
    index("lead_claims_user_idx").on(t.userId),
    index("lead_claims_expiry_idx").on(t.expiresAt),
  ],
);
