import { z } from "zod";

export const PartnerCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  roleLabel: z.string().trim().min(2).max(100),
  userId: z.string().uuid().nullable().optional(),
  sort: z.number().int().min(0).max(10000).default(0),
});

export const PartnerUpdateSchema = PartnerCreateSchema.partial().extend({
  active: z.boolean().optional(),
});

export const ResponsibilityItemInputSchema = z.object({
  partnerId: z.string().uuid(),
  categoryCode: z.string().trim().min(1).max(40),
  categoryName: z.string().trim().min(1).max(160),
  categorySort: z.number().int().min(0).max(10000),
  itemCode: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(1).max(180),
  pointsX100: z.number().int().min(0).max(1000000),
  entails: z.string().max(10000).nullable().optional(),
  rationale: z.string().max(10000).nullable().optional(),
  sort: z.number().int().min(0).max(10000).default(0),
  active: z.boolean().default(true),
});

export const ResponsibilityDraftUpdateSchema = z.object({
  items: z.array(ResponsibilityItemInputSchema).max(1000),
});
export const ResponsibilityDraftCreateSchema = z.object({
  fromVersionId: z.string().uuid().optional(),
});
export const ResponsibilityActivateSchema = z.object({
  reason: z.string().trim().min(10).max(500),
});
export const ResponsibilityPreviewQuerySchema = z.object({
  sampleMinor: z.coerce.number().int().min(0).max(10_000_000_000_000).optional(),
});

export type PartnerCreateInput = z.infer<typeof PartnerCreateSchema>;
export type PartnerUpdateInput = z.infer<typeof PartnerUpdateSchema>;
export type ResponsibilityItemInput = z.infer<typeof ResponsibilityItemInputSchema>;
export type ResponsibilityDraftUpdateInput = z.infer<typeof ResponsibilityDraftUpdateSchema>;
export type ResponsibilityDraftCreateInput = z.infer<typeof ResponsibilityDraftCreateSchema>;
export type ResponsibilityActivateInput = z.infer<typeof ResponsibilityActivateSchema>;
