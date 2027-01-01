import { Body, Controller, Get, Inject, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { type AuthUser, CurrentUser, RequirePermissions } from "../access/auth-user";
import { clientInfo } from "../common/client-info";
import { badRequest } from "../common/errors";

import type { UpdateSettingsDto } from "./settings.dto";
import { SettingsService } from "./settings.service";

@Controller("settings")
export class SettingsController {
  constructor(@Inject(SettingsService) private readonly settings: SettingsService) {}

  @RequirePermissions("settings.view")
  @Get()
  list() {
    return this.settings.list();
  }

  @Get("team-mode")
  teamMode() {
    return this.settings.teamMode();
  }

  @RequirePermissions("quotes.settings")
  @Get("finance")
  async finance() {
    return (await this.settings.list()).filter((item) => item.key.startsWith("finance."));
  }

  @RequirePermissions("quotes.settings")
  @Put("finance")
  financeUpdate(
    @Body() dto: UpdateSettingsDto,
    @CurrentUser() actor: AuthUser,
    @Req() req: Request,
  ) {
    if (
      Object.keys(dto.values).length === 0 ||
      Object.keys(dto.values).some((key) => !key.startsWith("finance."))
    )
      throw badRequest(
        "INVALID_FINANCE_SETTING",
        "Only finance settings can be changed through this endpoint.",
      );
    return this.settings.update(dto, actor, clientInfo(req));
  }

  @RequirePermissions("settings.view")
  @Get("history")
  history(@Query("key") key?: string) {
    return this.settings.history(key);
  }

  @RequirePermissions("settings.manage")
  @Put()
  update(@Body() dto: UpdateSettingsDto, @CurrentUser() actor: AuthUser, @Req() req: Request) {
    return this.settings.update(dto, actor, clientInfo(req));
  }
}
