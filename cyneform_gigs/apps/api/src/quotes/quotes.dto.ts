import {
  QuoteApplySolveSchema,
  QuoteBulkSchema,
  QuoteCatalogManageSchema,
  QuoteCategoryManageSchema,
  QuoteCreateSchema,
  QuotePresetManageSchema,
  QuoteReasonSchema,
  QuoteRenumberSchema,
  QuoteSaveSchema,
  QuoteSolveSchema,
  QuoteStatusSchema,
} from "@cyneform/validators";
import { createZodDto } from "nestjs-zod";

export class QuoteCreateDto extends createZodDto(QuoteCreateSchema) {}
export class QuoteSaveDto extends createZodDto(QuoteSaveSchema) {}
export class QuoteStatusDto extends createZodDto(QuoteStatusSchema) {}
export class QuoteReasonDto extends createZodDto(QuoteReasonSchema) {}
export class QuoteTargetDto extends createZodDto(QuoteSolveSchema) {}
export class QuoteBulkDto extends createZodDto(QuoteBulkSchema) {}
export class QuoteApplySolveDto extends createZodDto(QuoteApplySolveSchema) {}
export class QuoteRenumberDto extends createZodDto(QuoteRenumberSchema) {}
export class QuoteCategoryManageDto extends createZodDto(QuoteCategoryManageSchema) {}
export class QuoteCatalogManageDto extends createZodDto(QuoteCatalogManageSchema) {}
export class QuotePresetManageDto extends createZodDto(QuotePresetManageSchema) {}
