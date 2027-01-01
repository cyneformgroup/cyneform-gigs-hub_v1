import {
  asc,
  db,
  desc,
  eq,
  partners,
  responsibilityItems,
  responsibilitySchemes,
} from "@cyneform/db";
import { largestRemainder } from "@cyneform/finance";
import type {
  PartnerCreateInput,
  PartnerUpdateInput,
  ResponsibilityDraftUpdateInput,
} from "@cyneform/types";
import { Inject, Injectable } from "@nestjs/common";
import type { AuthUser } from "../access/auth-user";
import { AuditService } from "../audit/audit.service";
import type { ClientInfo } from "../common/client-info";
import { badRequest, conflict, notFound } from "../common/errors";

@Injectable()
export class PartnersService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async listPartners() {
    return db.select().from(partners).orderBy(asc(partners.sort), asc(partners.name));
  }

  async createPartner(input: PartnerCreateInput, actor: AuthUser, client?: ClientInfo) {
    await db.insert(partners).values({ ...input, userId: input.userId ?? null });
    const [created] = await db
      .select()
      .from(partners)
      .where(eq(partners.code, input.code))
      .limit(1);
    if (!created) throw new Error("Partner insert did not return a row");
    await this.audit.record({
      actor,
      action: "partners.created",
      targetType: "partner",
      targetId: created.id,
      details: { code: created.code },
      client,
    });
    return created;
  }

  async updatePartner(id: string, input: PartnerUpdateInput, actor: AuthUser, client?: ClientInfo) {
    const [before] = await db.select().from(partners).where(eq(partners.id, id)).limit(1);
    if (!before) throw notFound("Partner not found.");
    if (Object.keys(input).length === 0)
      throw badRequest("NO_CHANGE", "No partner fields were supplied.");
    await db.update(partners).set(input).where(eq(partners.id, id));
    await this.audit.record({
      actor,
      action: "partners.updated",
      targetType: "partner",
      targetId: id,
      details: { fields: Object.keys(input) },
      client,
    });
    const [updated] = await db.select().from(partners).where(eq(partners.id, id)).limit(1);
    return updated;
  }

  async active() {
    const [scheme] = await db
      .select()
      .from(responsibilitySchemes)
      .where(eq(responsibilitySchemes.status, "active"))
      .limit(1);
    if (!scheme) throw notFound("There is no active responsibility scheme.");
    return this.schemeView(scheme.id);
  }

  async versions() {
    return db
      .select()
      .from(responsibilitySchemes)
      .orderBy(desc(responsibilitySchemes.version))
      .limit(100);
  }

  async version(id: string) {
    const [scheme] = await db
      .select()
      .from(responsibilitySchemes)
      .where(eq(responsibilitySchemes.id, id))
      .limit(1);
    if (!scheme) throw notFound("Responsibility scheme not found.");
    return this.schemeView(id);
  }

  private async schemeView(id: string) {
    const [scheme] = await db
      .select()
      .from(responsibilitySchemes)
      .where(eq(responsibilitySchemes.id, id))
      .limit(1);
    if (!scheme) throw notFound("Responsibility scheme not found.");
    const allPartners = await this.listPartners();
    const items = await db
      .select()
      .from(responsibilityItems)
      .where(eq(responsibilityItems.schemeId, id))
      .orderBy(asc(responsibilityItems.categorySort), asc(responsibilityItems.sort));
    const activePartnerIds = new Set(allPartners.filter((p) => p.active).map((p) => p.id));
    const totals = allPartners.map((partner) => ({
      partnerId: partner.id,
      code: partner.code,
      name: partner.name,
      pointsX100: items
        .filter((i) => i.partnerId === partner.id && i.active && activePartnerIds.has(partner.id))
        .reduce((sum, i) => sum + i.pointsX100, 0),
    }));
    const grandTotalX100 = totals.reduce((sum, p) => sum + p.pointsX100, 0);
    return {
      scheme,
      partners: allPartners,
      items,
      totals: totals.map((p) => ({
        ...p,
        shareBp: grandTotalX100
          ? Math.floor((p.pointsX100 * 10000 + Math.floor(grandTotalX100 / 2)) / grandTotalX100)
          : 0,
      })),
      grandTotalX100,
    };
  }

  async createDraft(fromVersionId: string | undefined, actor: AuthUser, client?: ClientInfo) {
    const source = fromVersionId
      ? (
          await db
            .select()
            .from(responsibilitySchemes)
            .where(eq(responsibilitySchemes.id, fromVersionId))
            .limit(1)
        )[0]
      : (
          await db
            .select()
            .from(responsibilitySchemes)
            .where(eq(responsibilitySchemes.status, "active"))
            .limit(1)
        )[0];
    if (!source) throw notFound("Source responsibility scheme not found.");
    const result = await db.transaction(async (tx) => {
      const [latest] = await tx
        .select({ version: responsibilitySchemes.version })
        .from(responsibilitySchemes)
        .orderBy(desc(responsibilitySchemes.version))
        .limit(1)
        .for("update");
      const [draft] = await tx
        .insert(responsibilitySchemes)
        .values({
          version: (latest?.version ?? 0) + 1,
          status: "draft",
          reason: `Draft copied from v${source.version}`,
          createdBy: actor.id,
        })
        .$returningId();
      const sourceItems = await tx
        .select()
        .from(responsibilityItems)
        .where(eq(responsibilityItems.schemeId, source.id));
      if (sourceItems.length)
        await tx.insert(responsibilityItems).values(
          sourceItems.map((item) => ({
            schemeId: draft.id,
            partnerId: item.partnerId,
            categoryCode: item.categoryCode,
            categoryName: item.categoryName,
            categorySort: item.categorySort,
            itemCode: item.itemCode,
            name: item.name,
            pointsX100: item.pointsX100,
            entails: item.entails,
            rationale: item.rationale,
            sort: item.sort,
            active: item.active,
          })),
        );
      return { id: draft.id, version: (latest?.version ?? 0) + 1 };
    });
    await this.audit.record({
      actor,
      action: "partners.scheme_draft_created",
      targetType: "responsibility_scheme",
      targetId: result.id,
      details: { version: result.version, sourceVersion: source.version },
      client,
    });
    return this.version(result.id);
  }

  async replaceDraft(
    id: string,
    input: ResponsibilityDraftUpdateInput,
    actor: AuthUser,
    client?: ClientInfo,
  ) {
    const [scheme] = await db
      .select()
      .from(responsibilitySchemes)
      .where(eq(responsibilitySchemes.id, id))
      .limit(1);
    if (!scheme) throw notFound("Responsibility scheme not found.");
    if (scheme.status !== "draft")
      throw conflict("SCHEME_IMMUTABLE", "Only draft responsibility schemes can be edited.");
    const codes = new Set<string>();
    for (const item of input.items) {
      const key = `${item.partnerId}:${item.itemCode}`;
      if (codes.has(key))
        throw badRequest("DUPLICATE_ITEM", "Item codes must be unique per partner.");
      codes.add(key);
    }
    const validPartners = new Set((await this.listPartners()).map((p) => p.id));
    if (input.items.some((item) => !validPartners.has(item.partnerId)))
      throw badRequest(
        "UNKNOWN_PARTNER",
        "Every responsibility item must reference an existing partner.",
      );
    await db.transaction(async (tx) => {
      await tx.delete(responsibilityItems).where(eq(responsibilityItems.schemeId, id));
      if (input.items.length)
        await tx.insert(responsibilityItems).values(
          input.items.map((item) => ({
            ...item,
            schemeId: id,
            entails: item.entails ?? null,
            rationale: item.rationale ?? null,
          })),
        );
    });
    await this.audit.record({
      actor,
      action: "partners.scheme_draft_updated",
      targetType: "responsibility_scheme",
      targetId: id,
      details: { itemCount: input.items.length },
      client,
    });
    return this.version(id);
  }

  async deleteDraft(id: string, actor: AuthUser, client?: ClientInfo) {
    const [scheme] = await db
      .select()
      .from(responsibilitySchemes)
      .where(eq(responsibilitySchemes.id, id))
      .limit(1);
    if (!scheme) throw notFound("Responsibility scheme not found.");
    if (scheme.status !== "draft")
      throw conflict("SCHEME_IMMUTABLE", "Only draft schemes can be deleted.");
    await db.transaction(async (tx) => {
      await tx.delete(responsibilityItems).where(eq(responsibilityItems.schemeId, id));
      await tx.delete(responsibilitySchemes).where(eq(responsibilitySchemes.id, id));
    });
    await this.audit.record({
      actor,
      action: "partners.scheme_draft_deleted",
      targetType: "responsibility_scheme",
      targetId: id,
      details: { version: scheme.version },
      client,
    });
    return { deleted: true };
  }

  async preview(id: string, sampleMinor = 100_000_000) {
    const draft = await this.version(id);
    if (draft.scheme.status !== "draft")
      throw conflict("NOT_DRAFT", "What-if preview is available for drafts.");
    const active = (
      await db
        .select()
        .from(responsibilitySchemes)
        .where(eq(responsibilitySchemes.status, "active"))
        .limit(1)
    )[0];
    const before = active ? await this.schemeView(active.id) : null;
    const points = (view: Awaited<ReturnType<PartnersService["schemeView"]>> | null) =>
      (view?.totals ?? []).map((p) => ({
        partnerId: p.partnerId,
        code: p.code,
        pointsX100: p.pointsX100,
      }));
    const oldSplit = largestRemainder(sampleMinor, points(before));
    const newSplit = largestRemainder(sampleMinor, points(draft));
    return { sampleMinor, before: oldSplit, after: newSplit };
  }

  async activate(id: string, reason: string, actor: AuthUser, client?: ClientInfo) {
    const activatedAt = new Date();
    await db.transaction(async (tx) => {
      const [draft] = await tx
        .select()
        .from(responsibilitySchemes)
        .where(eq(responsibilitySchemes.id, id))
        .limit(1)
        .for("update");
      if (!draft) throw notFound("Responsibility scheme not found.");
      if (draft.status !== "draft") throw conflict("NOT_DRAFT", "Only a draft can be activated.");
      const activeSchemes = await tx
        .select({ id: responsibilitySchemes.id })
        .from(responsibilitySchemes)
        .where(eq(responsibilitySchemes.status, "active"))
        .for("update");
      const activePartners = await tx.select().from(partners).where(eq(partners.active, true));
      const items = await tx
        .select()
        .from(responsibilityItems)
        .where(eq(responsibilityItems.schemeId, id));
      const totals = new Map<string, number>();
      for (const item of items)
        if (item.active)
          totals.set(item.partnerId, (totals.get(item.partnerId) ?? 0) + item.pointsX100);
      if (
        activePartners.length === 0 ||
        activePartners.some((partner) => (totals.get(partner.id) ?? 0) <= 0)
      )
        throw badRequest(
          "INVALID_TOTAL",
          "Every active partner needs positive responsibility points.",
        );
      if (activePartners.reduce((sum, partner) => sum + (totals.get(partner.id) ?? 0), 0) <= 0)
        throw badRequest("INVALID_TOTAL", "Active partner points must total more than zero.");
      for (const active of activeSchemes)
        await tx
          .update(responsibilitySchemes)
          .set({ status: "archived" })
          .where(eq(responsibilitySchemes.id, active.id));
      await tx
        .update(responsibilitySchemes)
        .set({
          status: "active",
          reason,
          activatedBy: actor.id,
          activatedAt,
          effectiveFrom: activatedAt,
        })
        .where(eq(responsibilitySchemes.id, id));
    });
    await this.audit.record({
      actor,
      action: "partners.scheme_activated",
      targetType: "responsibility_scheme",
      targetId: id,
      details: { reason },
      client,
    });
    return this.version(id);
  }
}
