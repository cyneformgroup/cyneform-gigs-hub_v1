import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { PartnersController, ResponsibilityController } from "./partners.controller";
import { PartnersService } from "./partners.service";

@Module({
  imports: [AuditModule],
  controllers: [PartnersController, ResponsibilityController],
  providers: [PartnersService],
})
export class PartnersModule {}
