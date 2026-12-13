import { AcknowledgeTermsSchema, RunQuerySchema, SourceInputSchema } from "@cyneform/validators";
import { createZodDto } from "nestjs-zod";

export class SourceInputDto extends createZodDto(SourceInputSchema) {}
export class RunQueryDto extends createZodDto(RunQuerySchema) {}
export class AcknowledgeTermsDto extends createZodDto(AcknowledgeTermsSchema) {}
