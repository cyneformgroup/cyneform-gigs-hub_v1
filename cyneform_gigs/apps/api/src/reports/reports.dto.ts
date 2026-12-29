import {
  AdminReportQuerySchema,
  DecideReportEditSchema,
  EditWeeklyReportSchema,
  RequestReportEditSchema,
  SubmissionQuerySchema,
  SubmitReportSchema,
} from "@cyneform/validators";
import { createZodDto } from "nestjs-zod";

export class SubmitReportDto extends createZodDto(SubmitReportSchema) {}
export class RequestReportEditDto extends createZodDto(RequestReportEditSchema) {}
export class EditWeeklyReportDto extends createZodDto(EditWeeklyReportSchema) {}
export class DecideReportEditDto extends createZodDto(DecideReportEditSchema) {}
export class AdminReportQueryDto extends createZodDto(AdminReportQuerySchema) {}
export class SubmissionQueryDto extends createZodDto(SubmissionQuerySchema) {}
