import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  datetime,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { createdAt, pk, ts, updatedAt, uuidCol } from "../../columns";
import { users } from "../../users/schema";

export const partners = mysqlTable(
  "partners",
  {
    id: pk(),
    code: varchar("code", { length: 20 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    roleLabel: varchar("role_label", { length: 100 }).notNull(),
    userId: uuidCol("user_id").references(() => users.id),
    active: boolean("active").notNull().default(true),
    sort: int("sort").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("partners_code_uq").on(t.code)],
);

export const responsibilitySchemes = mysqlTable(
  "responsibility_schemes",
  {
    id: pk(),
    version: int("version").notNull(),
    status: mysqlEnum("status", ["draft", "active", "archived"]).notNull(),
    reason: varchar("reason", { length: 500 }).notNull(),
    effectiveFrom: ts("effective_from"),
    createdBy: uuidCol("created_by")
      .notNull()
      .references(() => users.id),
    activatedBy: uuidCol("activated_by").references(() => users.id),
    activatedAt: ts("activated_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("responsibility_schemes_version_uq").on(t.version)],
);

export const responsibilityItems = mysqlTable(
  "responsibility_items",
  {
    id: pk(),
    schemeId: uuidCol("scheme_id")
      .notNull()
      .references(() => responsibilitySchemes.id),
    partnerId: uuidCol("partner_id")
      .notNull()
      .references(() => partners.id),
    categoryCode: varchar("category_code", { length: 40 }).notNull(),
    categoryName: varchar("category_name", { length: 160 }).notNull(),
    categorySort: int("category_sort").notNull(),
    itemCode: varchar("item_code", { length: 60 }).notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    pointsX100: int("points_x100", { unsigned: true }).notNull(),
    entails: text("entails"),
    rationale: text("rationale"),
    sort: int("sort").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("responsibility_item_code_uq").on(t.schemeId, t.partnerId, t.itemCode)],
);

export const quoteCategories = mysqlTable(
  "quote_categories",
  {
    id: pk(),
    code: varchar("code", { length: 60 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    sort: int("sort").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("quote_categories_code_uq").on(t.code)],
);

export const quotes = mysqlTable(
  "quotes",
  {
    id: pk(),
    number: varchar("number", { length: 20 }).notNull(),
    title: varchar("title", { length: 240 }).notNull(),
    clientName: varchar("client_name", { length: 255 }),
    crmEntryId: uuidCol("crm_entry_id"),
    categoryId: uuidCol("category_id")
      .notNull()
      .references(() => quoteCategories.id),
    presetId: uuidCol("preset_id"),
    currency: varchar("currency", { length: 3 }).notNull().default("KES"),
    status: mysqlEnum("status", ["draft", "sent", "won", "lost", "archived"])
      .notNull()
      .default("draft"),
    version: int("version").notNull().default(1),
    notes: text("notes"),
    ratesSnapshot: text("rates_snapshot").notNull(),
    partnerSnapshot: text("partner_snapshot").notNull(),
    createdBy: uuidCol("created_by")
      .notNull()
      .references(() => users.id),
    lockedAt: ts("locked_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("quotes_number_uq").on(t.number)],
);

export const quoteLines = mysqlTable(
  "quote_lines",
  {
    id: pk(),
    quoteId: uuidCol("quote_id")
      .notNull()
      .references(() => quotes.id),
    sort: int("sort").notNull(),
    entryNo: int("entry_no").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    kind: varchar("kind", { length: 32 }).notNull(),
    qtyX1000: int("qty_x1000", { unsigned: true }).notNull().default(1000),
    unit: varchar("unit", { length: 20 }).notNull().default("unit"),
    unitAmountMinor: bigint("unit_amount_minor", { mode: "number", unsigned: true })
      .notNull()
      .default(0),
    pctOfGrossBp: int("pct_of_gross_bp", { unsigned: true }),
    debitMinor: bigint("debit_minor", { mode: "number", unsigned: true }).notNull().default(0),
    creditMinor: bigint("credit_minor", { mode: "number", unsigned: true }).notNull().default(0),
    whtApplies: boolean("wht_applies").notNull().default(false),
    etimsReminder: boolean("etims_reminder").notNull().default(false),
    etimsRef: varchar("etims_ref", { length: 80 }),
    included: boolean("included").notNull().default(true),
    placeholder: boolean("is_placeholder").notNull().default(false),
    note: varchar("note", { length: 500 }),
  },
  (t) => [uniqueIndex("quote_lines_order_uq").on(t.quoteId, t.sort)],
);

export const quoteEvents = mysqlTable("quote_events", {
  id: pk(),
  quoteId: uuidCol("quote_id")
    .notNull()
    .references(() => quotes.id),
  event: varchar("event", { length: 40 }).notNull(),
  data: text("data"),
  reason: varchar("reason", { length: 500 }),
  actorId: uuidCol("actor_id")
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
});

export const quoteCatalogItems = mysqlTable(
  "quote_catalog_items",
  {
    id: pk(),
    code: varchar("code", { length: 80 }).notNull(),
    categoryId: uuidCol("category_id").references(() => quoteCategories.id),
    title: varchar("title", { length: 240 }).notNull(),
    description: text("description"),
    kind: varchar("kind", { length: 32 }).notNull(),
    defaultQtyX1000: int("default_qty_x1000", { unsigned: true }).notNull().default(1000),
    unit: varchar("unit", { length: 20 }).notNull().default("unit"),
    unitAmountMinor: bigint("default_unit_amount_minor", { mode: "number", unsigned: true })
      .notNull()
      .default(0),
    defaultPctOfGrossBp: int("default_pct_of_gross_bp", { unsigned: true }),
    whtApplies: boolean("wht_applies").notNull().default(false),
    etimsReminder: boolean("etims_required").notNull().default(false),
    placeholder: boolean("is_placeholder").notNull().default(true),
    active: boolean("active").notNull().default(true),
    sort: int("sort").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("quote_catalog_code_uq").on(t.code)],
);

export const quotePresets = mysqlTable(
  "quote_presets",
  {
    id: pk(),
    categoryId: uuidCol("category_id")
      .notNull()
      .references(() => quoteCategories.id),
    name: varchar("name", { length: 180 }).notNull(),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    sort: int("sort").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("quote_presets_category_name_uq").on(t.categoryId, t.name)],
);

export const quotePresetLines = mysqlTable("quote_preset_lines", {
  id: pk(),
  presetId: uuidCol("preset_id")
    .notNull()
    .references(() => quotePresets.id),
  sort: int("sort").notNull(),
  catalogItemId: uuidCol("catalog_item_id").references(() => quoteCatalogItems.id),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  kind: varchar("kind", { length: 32 }).notNull(),
  qtyX1000: int("qty_x1000", { unsigned: true }).notNull().default(1000),
  unit: varchar("unit", { length: 20 }).notNull().default("unit"),
  unitAmountMinor: bigint("unit_amount_minor", { mode: "number", unsigned: true })
    .notNull()
    .default(0),
  pctOfGrossBp: int("pct_of_gross_bp", { unsigned: true }),
  whtApplies: boolean("wht_applies").notNull().default(false),
  etimsRequired: boolean("etims_required").notNull().default(false),
  includedByDefault: boolean("included_by_default").notNull().default(true),
  placeholder: boolean("is_placeholder").notNull().default(true),
});

export const quoteCounters = mysqlTable("quote_counters", {
  year: int("year").primaryKey(),
  nextNumber: int("next_number").notNull().default(1),
  updatedAt: datetime("updated_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
});
