import { z } from "zod";

export const QUOTE_LINE_KINDS = [
  "revenue",
  "bdp_commission",
  "developer_fee",
  "external_crew",
  "hard_cost",
  "other_expense",
] as const;
export const QuoteLineInputSchema = z.object({
  id: z.string().uuid().optional(),
  entryNo: z.number().int().min(1).max(10000).optional(),
  title: z.string().trim().min(1).max(255),
  description: z.string().max(10000).nullable().optional(),
  kind: z.enum(QUOTE_LINE_KINDS),
  qtyX1000: z.number().int().min(0).max(1000000),
  unit: z.string().trim().min(1).max(20).default("unit"),
  unitAmountMinor: z.number().int().min(0).max(10_000_000_000_000),
  pctOfGrossBp: z.number().int().min(0).max(10000).nullable().optional(),
  whtApplies: z.boolean().default(false),
  etimsRequired: z.boolean().default(false),
  etimsRef: z.string().max(80).nullable().optional(),
  included: z.boolean().default(true),
  placeholder: z.boolean().default(false),
  note: z.string().max(500).nullable().optional(),
});

export const QuoteCreateSchema = z.object({
  title: z.string().trim().min(2).max(240),
  clientName: z.string().trim().max(255).nullable().optional(),
  categoryId: z.string().uuid(),
  presetId: z.string().uuid().optional(),
  blank: z.boolean().optional(),
});
export const QuoteSaveSchema = z.object({
  version: z.number().int().positive(),
  title: z.string().trim().min(2).max(240),
  clientName: z.string().trim().max(255).nullable().optional(),
  notes: z.string().max(20000).nullable().optional(),
  lines: z.array(QuoteLineInputSchema).max(300),
});
export const QuoteStatusSchema = z.object({
  status: z.enum(["sent", "won", "lost", "archived"]),
  reason: z.string().trim().max(500).optional(),
});
export const QuoteReasonSchema = z.object({ reason: z.string().trim().min(3).max(500) });
export const QuoteRecalculateSchema = z.object({});
export const QuoteTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("netCash"), amountMinor: z.number().int().min(0) }),
  z.object({ type: z.literal("taxableProfit"), amountMinor: z.number().int().min(0) }),
  z.object({ type: z.literal("marginBp"), bp: z.number().int().min(0).max(9999) }),
  z.object({ type: z.literal("breakEven") }),
]);
export const QuoteSolveSchema = z.object({ target: QuoteTargetSchema });
export const QuoteBulkSchema = z.object({
  version: z.number().int().positive(),
  startIndex: z.number().int().min(0).max(300).default(0),
  tsv: z.string().min(1).max(100000),
});
export const QuoteApplySolveSchema = z
  .object({
    version: z.number().int().positive(),
    target: QuoteTargetSchema,
    mode: z.enum(["proportional", "one_line"]),
    lineId: z.string().uuid().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.mode === "one_line" && !value.lineId) {
      ctx.addIssue({ code: "custom", path: ["lineId"], message: "Choose a revenue line." });
    }
  });
export const QuoteRenumberSchema = z.object({ version: z.number().int().positive() });
export const QuoteCategoryManageSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[A-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  description: z.string().max(10000).nullable().optional(),
  sort: z.number().int().min(0).max(10000).default(0),
  active: z.boolean().default(true),
});
export const QuoteCatalogManageSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[A-Z0-9_-]+$/),
  categoryId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(240),
  description: z.string().max(10000).nullable().optional(),
  kind: z.enum(QUOTE_LINE_KINDS),
  defaultQtyX1000: z.number().int().min(0).max(1000000).default(1000),
  unit: z.string().trim().min(1).max(20).default("unit"),
  unitAmountMinor: z.number().int().min(0).max(10_000_000_000_000).default(0),
  defaultPctOfGrossBp: z.number().int().min(0).max(10000).nullable().optional(),
  whtApplies: z.boolean().default(false),
  etimsRequired: z.boolean().default(false),
  placeholder: z.boolean().default(true),
  active: z.boolean().default(true),
  sort: z.number().int().min(0).max(10000).default(0),
});
export const QuotePresetLineManageSchema = QuoteLineInputSchema.extend({
  catalogItemId: z.string().uuid().nullable().optional(),
});
export const QuotePresetManageSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(180),
  description: z.string().max(10000).nullable().optional(),
  active: z.boolean().default(true),
  sort: z.number().int().min(0).max(10000).default(0),
  lines: z.array(QuotePresetLineManageSchema).max(300),
});

export type QuoteCreateInput = z.infer<typeof QuoteCreateSchema>;
export type QuoteSaveInput = z.infer<typeof QuoteSaveSchema>;
export type QuoteLineInput = z.infer<typeof QuoteLineInputSchema>;
export type QuoteStatusInput = z.infer<typeof QuoteStatusSchema>;
export type QuoteTargetInput = z.infer<typeof QuoteTargetSchema>;
export type QuoteBulkInput = z.infer<typeof QuoteBulkSchema>;
export type QuoteApplySolveInput = z.infer<typeof QuoteApplySolveSchema>;
export type QuoteCategoryManageInput = z.infer<typeof QuoteCategoryManageSchema>;
export type QuoteCatalogManageInput = z.infer<typeof QuoteCatalogManageSchema>;
export type QuotePresetManageInput = z.infer<typeof QuotePresetManageSchema>;
