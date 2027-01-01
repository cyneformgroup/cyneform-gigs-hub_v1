import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { type AuthUser, CurrentUser, RequirePermissions } from "../access/auth-user";
import { clientInfo } from "../common/client-info";
import type {
  PartnerCreateDto,
  PartnerUpdateDto,
  ResponsibilityActivateDto,
  ResponsibilityDraftCreateDto,
  ResponsibilityDraftUpdateDto,
} from "./partners.dto";
import { PartnersService } from "./partners.service";

@Controller("partners")
export class PartnersController {
  constructor(@Inject(PartnersService) private readonly service: PartnersService) {}

  @RequirePermissions("partners.view")
  @Get()
  list() {
    return this.service.listPartners();
  }

  @RequirePermissions("partners.manage")
  @Post()
  create(@Body() dto: PartnerCreateDto, @CurrentUser() actor: AuthUser, @Req() req: Request) {
    return this.service.createPartner(dto, actor, clientInfo(req));
  }

  @RequirePermissions("partners.manage")
  @Patch(":id")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PartnerUpdateDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.updatePartner(id, dto, actor, clientInfo(req));
  }
}

@Controller("responsibility")
export class ResponsibilityController {
  constructor(@Inject(PartnersService) private readonly service: PartnersService) {}

  @RequirePermissions("partners.view")
  @Get("active")
  active() {
    return this.service.active();
  }

  @RequirePermissions("partners.view")
  @Get("versions")
  versions() {
    return this.service.versions();
  }

  @RequirePermissions("partners.view")
  @Get("versions/:id")
  version(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.version(id);
  }

  @RequirePermissions("partners.manage")
  @Post("drafts")
  draft(
    @Body() dto: ResponsibilityDraftCreateDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.createDraft(dto.fromVersionId, actor, clientInfo(req));
  }

  @RequirePermissions("partners.manage")
  @Put("drafts/:id")
  updateDraft(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ResponsibilityDraftUpdateDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.replaceDraft(id, dto, actor, clientInfo(req));
  }

  @RequirePermissions("partners.manage")
  @Delete("drafts/:id")
  deleteDraft(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.deleteDraft(id, actor, clientInfo(req));
  }

  @RequirePermissions("partners.manage")
  @Get("drafts/:id/preview")
  preview(@Param("id", ParseUUIDPipe) id: string, @Query("sampleMinor") sampleMinor?: string) {
    return this.service.preview(id, sampleMinor ? Number(sampleMinor) : undefined);
  }

  @RequirePermissions("partners.manage")
  @Post("drafts/:id/activate")
  activate(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ResponsibilityActivateDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.activate(id, dto.reason, actor, clientInfo(req));
  }
}
