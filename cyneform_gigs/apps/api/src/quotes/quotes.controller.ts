import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { type AuthUser, CurrentUser, RequirePermissions } from "../access/auth-user";
import { clientInfo } from "../common/client-info";
import type {
  QuoteApplySolveDto,
  QuoteBulkDto,
  QuoteCatalogManageDto,
  QuoteCategoryManageDto,
  QuoteCreateDto,
  QuotePresetManageDto,
  QuoteReasonDto,
  QuoteRenumberDto,
  QuoteSaveDto,
  QuoteStatusDto,
  QuoteTargetDto,
} from "./quotes.dto";
import { QuotesService } from "./quotes.service";

@Controller("quotes")
export class QuotesController {
  constructor(@Inject(QuotesService) private readonly service: QuotesService) {}

  @RequirePermissions("quotes.view")
  @Get("summary")
  summary() {
    return this.service.summary();
  }

  @RequirePermissions("quotes.view")
  @Get("catalog/categories")
  categories() {
    return this.service.categories();
  }

  @RequirePermissions("quotes.settings")
  @Get("catalog/admin")
  catalogAdmin() {
    return this.service.catalogAdmin();
  }

  @RequirePermissions("quotes.settings")
  @Post("catalog/categories")
  createCategory(
    @Body() dto: QuoteCategoryManageDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.saveCategory(dto, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.settings")
  @Patch("catalog/categories/:id")
  updateCategory(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteCategoryManageDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.saveCategory(dto, actor, clientInfo(req), id);
  }

  @RequirePermissions("quotes.settings")
  @Post("catalog/items")
  createCatalogItem(
    @Body() dto: QuoteCatalogManageDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.saveCatalogItem(dto, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.settings")
  @Patch("catalog/items/:id")
  updateCatalogItem(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteCatalogManageDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.saveCatalogItem(dto, actor, clientInfo(req), id);
  }

  @RequirePermissions("quotes.settings")
  @Post("catalog/presets")
  createPreset(
    @Body() dto: QuotePresetManageDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.savePreset(dto, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.settings")
  @Patch("catalog/presets/:id")
  updatePreset(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuotePresetManageDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.savePreset(dto, actor, clientInfo(req), id);
  }

  @RequirePermissions("quotes.view")
  @Get("catalog/presets")
  presets(@Query("categoryId") categoryId?: string) {
    return this.service.presets(categoryId);
  }

  @RequirePermissions("quotes.view")
  @Get()
  list(
    @Query("status") status?: string,
    @Query("categoryId") categoryId?: string,
    @Query("q") q?: string,
  ) {
    return this.service.list({ status, categoryId, q });
  }

  @RequirePermissions("quotes.view")
  @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }

  @RequirePermissions("quotes.view")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get(":id/export")
  async exportFile(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("format") format: string,
    @Query("view") view: string,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (format !== "pdf" && format !== "csv")
      return res.status(400).json({ message: "Supported exports are PDF and CSV." });
    if (view !== "internal" && view !== "client")
      return res.status(400).json({ message: "Export view must be internal or client." });
    const file = await this.service.exportFile(id, format, view, actor, clientInfo(req));
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.end(file.body);
  }

  @RequirePermissions("quotes.manage")
  @Post()
  create(@Body() dto: QuoteCreateDto, @CurrentUser() actor: AuthUser, @Req() req: Request) {
    return this.service.create(dto, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Put(":id")
  save(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteSaveDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.save(id, dto, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/status")
  status(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteStatusDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.changeStatus(id, dto, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/reopen")
  reopen(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteReasonDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.reopen(id, dto.reason, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/duplicate")
  duplicate(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.duplicate(id, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/recalculate")
  recalculate(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.recalculate(id, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/lines/bulk")
  bulkPaste(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteBulkDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.bulkPaste(id, dto, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/renumber")
  renumber(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteRenumberDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.renumber(id, dto.version, actor, clientInfo(req));
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/solve")
  solve(@Param("id", ParseUUIDPipe) id: string, @Body() dto: QuoteTargetDto) {
    return this.service.solve(id, dto.target);
  }

  @RequirePermissions("quotes.manage")
  @Post(":id/apply-solve")
  applySolve(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuoteApplySolveDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.applySolve(id, dto, actor, clientInfo(req));
  }
}
