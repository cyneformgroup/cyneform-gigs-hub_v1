import {
  PartnerCreateSchema,
  PartnerUpdateSchema,
  ResponsibilityActivateSchema,
  ResponsibilityDraftCreateSchema,
  ResponsibilityDraftUpdateSchema,
} from "@cyneform/validators";
import { createZodDto } from "nestjs-zod";

export class PartnerCreateDto extends createZodDto(PartnerCreateSchema) {}
export class PartnerUpdateDto extends createZodDto(PartnerUpdateSchema) {}
export class ResponsibilityDraftCreateDto extends createZodDto(ResponsibilityDraftCreateSchema) {}
export class ResponsibilityDraftUpdateDto extends createZodDto(ResponsibilityDraftUpdateSchema) {}
export class ResponsibilityActivateDto extends createZodDto(ResponsibilityActivateSchema) {}
