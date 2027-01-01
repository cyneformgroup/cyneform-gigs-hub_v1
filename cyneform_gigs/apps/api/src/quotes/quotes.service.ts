import { randomUUID } from "node:crypto";
import {
  and,
  asc,
  db,
  desc,
  eq,
  getNumber,
  getSetting,
  partners,
  quoteCatalogItems,
  quoteCategories,
  quoteCounters,
  quoteEvents,
  quoteLines,
  quotePresetLines,
  quotePresets,
  quotes,
  responsibilityItems,
  responsibilitySchemes,
} from "@cyneform/db";
import {
  computeWaterfall,
  type LedgerLine,
  type PartnerPoints,
  type Rates,
  solveForTarget,
} from "@cyneform/finance";
import type {
  QuoteCreateInput,
  QuoteLineInput,
  QuoteSaveInput,
  QuoteStatusInput,
  QuoteTargetInput,
} from "@cyneform/types";
import type {
  QuoteApplySolveInput,
  QuoteBulkInput,
  QuoteCatalogManageInput,
  QuoteCategoryManageInput,
  QuotePresetManageInput,
} from "@cyneform/validators";
import { Inject, Injectable } from "@nestjs/common";
import type { AuthUser } from "../access/auth-user";
import { AuditService } from "../audit/audit.service";
import type { ClientInfo } from "../common/client-info";
import { badRequest, conflict, notFound } from "../common/errors";
import { heading, para, title as pdfTitle, renderPdf, table } from "../reports/pdf";

const isContractor = (kind: string) =>
  ["bdp_commission", "developer_fee", "external_crew"].includes(kind);
const toEngine = (line: QuoteLineInput): LedgerLine => ({
  id: line.id ?? crypto.randomUUID(),
  kind: line.kind,
  qty: line.qtyX1000 / 1000,
  unitAmountMinor: line.unitAmountMinor,
  ...(line.pctOfGrossBp == null ? {} : { pctOfGrossBp: line.pctOfGrossBp }),
  whtApplies: line.whtApplies,
  included: line.included,
});
const parseMoneyMinor = (value: string): number | null => {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const cents = Number(`${match[1]}${(match[2] ?? "").padEnd(2, "0")}`);
  return Number.isSafeInteger(cents) && cents <= 10_000_000_000_000 ? cents : null;
};
const parseQtyX1000 = (value: string): number | null => {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,3}))?$/.exec(value.trim());
  if (!match) return null;
  const qty = Number(`${match[1]}${(match[2] ?? "").padEnd(3, "0")}`);
  return Number.isSafeInteger(qty) && qty <= 1_000_000_000 ? qty : null;
};
const moneyText = (minor: number) =>
  `KES ${(minor / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const csvCell = (raw: unknown) => {
  let value = String(raw ?? "");
  if (/^[=+\-@]/.test(value)) value = `'${value}`;
  return `"${value.replaceAll('"', '""')}"`;
};

@Injectable()
export class QuotesService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  private async currentRates(): Promise<Rates> {
    return {
      corpTaxBp: await getNumber("finance.corpTaxBp"),
      vaultBp: await getNumber("finance.vaultBp"),
      dividendWhtBp: await getNumber("finance.dividendWhtBp"),
      contractorWhtBp: await getNumber("finance.contractorWhtBp"),
      vatBp: await getNumber("finance.vatBp"),
      vatEnabled: (await getSetting("finance.vatEnabled")) === true,
    };
  }

  private async activePartnerSnapshot() {
    const [scheme] = await db
      .select()
      .from(responsibilitySchemes)
      .where(eq(responsibilitySchemes.status, "active"))
      .limit(1);
    if (!scheme)
      throw badRequest(
        "NO_ACTIVE_SCHEME",
        "Activate a responsibility scheme before creating a quote.",
      );
    const items = await db
      .select()
      .from(responsibilityItems)
      .where(eq(responsibilityItems.schemeId, scheme.id));
    const activePartners = await db
      .select()
      .from(partners)
      .where(eq(partners.active, true))
      .orderBy(asc(partners.sort));
    const snapshot: PartnerPoints[] = activePartners.map((partner) => ({
      partnerId: partner.id,
      code: partner.code,
      pointsX100: items
        .filter((item) => item.partnerId === partner.id && item.active)
        .reduce((sum, item) => sum + item.pointsX100, 0),
    }));
    if (snapshot.reduce((sum, p) => sum + p.pointsX100, 0) <= 0)
      throw badRequest(
        "NO_PARTNER_POINTS",
        "The active responsibility scheme has no active points.",
      );
    return { schemeId: scheme.id, version: scheme.version, points: snapshot };
  }

  private calculate(lines: QuoteLineInput[], rates: Rates, pointRows: PartnerPoints[]) {
    if (lines.length > 300)
      throw badRequest("TOO_MANY_LINES", "A quote cannot have more than 300 lines.");
    for (const line of lines) {
      if (line.pctOfGrossBp != null && line.unitAmountMinor !== 0)
        throw badRequest(
          "AMBIGUOUS_LINE_AMOUNT",
          "A percent-of-gross line must have a zero unit amount.",
        );
      if (!isContractor(line.kind) && line.whtApplies)
        throw badRequest("INVALID_WHT", "Withholding tax applies only to contractor lines.");
    }
    try {
      return computeWaterfall(lines.map(toEngine), rates, pointRows);
    } catch (error) {
      throw badRequest(
        "INVALID_LEDGER",
        error instanceof Error ? error.message : "Invalid quote ledger.",
      );
    }
  }

  async list(filters: { status?: string; categoryId?: string; q?: string } = {}) {
    const rows = await db
      .select({ quote: quotes, category: quoteCategories.name })
      .from(quotes)
      .innerJoin(quoteCategories, eq(quoteCategories.id, quotes.categoryId))
      .orderBy(desc(quotes.updatedAt))
      .limit(100);
    const q = filters.q?.trim().toLowerCase();
    return rows
      .filter(
        ({ quote }) =>
          (!filters.status || quote.status === filters.status) &&
          (!filters.categoryId || quote.categoryId === filters.categoryId) &&
          (!q ||
            `${quote.number} ${quote.title} ${quote.clientName ?? ""}`.toLowerCase().includes(q)),
      )
      .map(({ quote, category }) => ({ ...quote, category }));
  }

  async categories() {
    return db
      .select()
      .from(quoteCategories)
      .where(eq(quoteCategories.active, true))
      .orderBy(asc(quoteCategories.sort));
  }

  async presets(categoryId?: string) {
    const rows = await db
      .select()
      .from(quotePresets)
      .where(eq(quotePresets.active, true))
      .orderBy(asc(quotePresets.sort), asc(quotePresets.name));
    return categoryId ? rows.filter((row) => row.categoryId === categoryId) : rows;
  }

  async catalogAdmin() {
    const [categories, items, presets, lines] = await Promise.all([
      db.select().from(quoteCategories).orderBy(asc(quoteCategories.sort)),
      db.select().from(quoteCatalogItems).orderBy(asc(quoteCatalogItems.sort)),
      db.select().from(quotePresets).orderBy(asc(quotePresets.sort), asc(quotePresets.name)),
      db.select().from(quotePresetLines).orderBy(asc(quotePresetLines.sort)),
    ]);
    return {
      categories,
      items,
      presets: presets.map((preset) => ({
        ...preset,
        lines: lines.filter((line) => line.presetId === preset.id),
      })),
    };
  }

  async saveCategory(
    input: QuoteCategoryManageInput,
    actor: AuthUser,
    client?: ClientInfo,
    id?: string,
  ) {
    const categoryId = id ?? randomUUID();
    if (id) await db.update(quoteCategories).set(input).where(eq(quoteCategories.id, id));
    else await db.insert(quoteCategories).values({ id: categoryId, ...input });
    await this.audit.record({
      actor,
      action: id ? "quotes.category_updated" : "quotes.category_created",
      targetType: "quote_category",
      targetId: categoryId,
      details: { code: input.code, active: input.active },
      client,
    });
    return this.catalogAdmin();
  }

  async saveCatalogItem(
    input: QuoteCatalogManageInput,
    actor: AuthUser,
    client?: ClientInfo,
    id?: string,
  ) {
    const itemId = id ?? randomUUID();
    const { etimsRequired, ...item } = input;
    const values = { ...item, etimsReminder: etimsRequired };
    if (id) await db.update(quoteCatalogItems).set(values).where(eq(quoteCatalogItems.id, id));
    else await db.insert(quoteCatalogItems).values({ id: itemId, ...values });
    await this.audit.record({
      actor,
      action: id ? "quotes.catalog_item_updated" : "quotes.catalog_item_created",
      targetType: "quote_catalog_item",
      targetId: itemId,
      details: { code: input.code, active: input.active },
      client,
    });
    return this.catalogAdmin();
  }

  async savePreset(
    input: QuotePresetManageInput,
    actor: AuthUser,
    client?: ClientInfo,
    id?: string,
  ) {
    const presetId = id ?? randomUUID();
    await db.transaction(async (tx) => {
      const { lines, ...preset } = input;
      if (id) {
        await tx.update(quotePresets).set(preset).where(eq(quotePresets.id, id));
        await tx.delete(quotePresetLines).where(eq(quotePresetLines.presetId, id));
      } else {
        await tx.insert(quotePresets).values({ id: presetId, ...preset });
      }
      if (lines.length) {
        await tx.insert(quotePresetLines).values(
          lines.map((line, index) => ({
            id: randomUUID(),
            presetId,
            sort: index + 1,
            catalogItemId: line.catalogItemId ?? null,
            title: line.title,
            description: line.description ?? null,
            kind: line.kind,
            qtyX1000: line.qtyX1000,
            unit: line.unit,
            unitAmountMinor: line.unitAmountMinor,
            pctOfGrossBp: line.pctOfGrossBp ?? null,
            whtApplies: line.whtApplies,
            etimsRequired: line.etimsRequired,
            includedByDefault: line.included,
            placeholder: line.placeholder,
          })),
        );
      }
    });
    await this.audit.record({
      actor,
      action: id ? "quotes.preset_updated" : "quotes.preset_created",
      targetType: "quote_preset",
      targetId: presetId,
      details: {
        categoryId: input.categoryId,
        lineCount: input.lines.length,
        active: input.active,
      },
      client,
    });
    return this.catalogAdmin();
  }

  async summary() {
    const rows = await db.select().from(quotes).orderBy(desc(quotes.updatedAt)).limit(1000);
    const counts = { draft: 0, sent: 0, won: 0, lost: 0, archived: 0 };
    let totalQuotedMinor = 0;
    let marginTotalBp = 0;
    let marginCount = 0;
    let wonNetCashLast12MonthsMinor = 0;
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - 12);
    for (const quote of rows) {
      counts[quote.status]++;
      const lines = await db.select().from(quoteLines).where(eq(quoteLines.quoteId, quote.id));
      const lineInputs: QuoteLineInput[] = lines.map((line) => ({
        title: line.title,
        description: line.description,
        kind: line.kind as QuoteLineInput["kind"],
        qtyX1000: line.qtyX1000,
        unit: line.unit,
        unitAmountMinor: line.unitAmountMinor,
        pctOfGrossBp: line.pctOfGrossBp,
        whtApplies: line.whtApplies,
        etimsRequired: line.etimsReminder,
        included: line.included,
        placeholder: line.placeholder,
      }));
      const rates = JSON.parse(quote.ratesSnapshot) as Rates;
      const points = (JSON.parse(quote.partnerSnapshot) as { points: PartnerPoints[] }).points;
      const water = this.calculate(lineInputs, rates, points);
      totalQuotedMinor += water.clientTotalMinor;
      if (water.grossMinor > 0) {
        marginTotalBp += water.marginBp;
        marginCount++;
      }
      if (quote.status === "won" && quote.updatedAt >= cutoff)
        wonNetCashLast12MonthsMinor += water.netCashMinor;
    }
    return {
      counts,
      totalQuotedMinor,
      averageMarginBp: marginCount ? Math.round(marginTotalBp / marginCount) : 0,
      wonNetCashLast12MonthsMinor,
    };
  }

  async get(id: string) {
    const [quote] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    if (!quote) throw notFound("Quote not found.");
    const lines = await db
      .select()
      .from(quoteLines)
      .where(eq(quoteLines.quoteId, id))
      .orderBy(asc(quoteLines.sort));
    const rates = JSON.parse(quote.ratesSnapshot) as Rates;
    const partnersSnap = JSON.parse(quote.partnerSnapshot) as { points: PartnerPoints[] };
    const computeLines: QuoteLineInput[] = lines.map((line) => ({
      id: line.id,
      entryNo: line.entryNo,
      title: line.title,
      description: line.description,
      kind: line.kind as QuoteLineInput["kind"],
      qtyX1000: line.qtyX1000,
      unit: line.unit,
      unitAmountMinor: line.unitAmountMinor,
      pctOfGrossBp: line.pctOfGrossBp,
      whtApplies: line.whtApplies,
      etimsRequired: line.etimsReminder,
      etimsRef: line.etimsRef,
      included: line.included,
      placeholder: line.placeholder,
      note: line.note,
    }));
    const waterfall = this.calculate(computeLines, rates, partnersSnap.points);
    const events = await db
      .select()
      .from(quoteEvents)
      .where(eq(quoteEvents.quoteId, id))
      .orderBy(desc(quoteEvents.createdAt));
    return { ...quote, lines, waterfall, events };
  }

  async create(input: QuoteCreateInput, actor: AuthUser, client?: ClientInfo) {
    const [category] = await db
      .select()
      .from(quoteCategories)
      .where(eq(quoteCategories.id, input.categoryId))
      .limit(1);
    if (!category?.active) throw notFound("Quote category not found.");
    const rates = await this.currentRates();
    const snapshot = await this.activePartnerSnapshot();
    let presetLines: QuoteLineInput[] = [];
    if (input.presetId) {
      const [preset] = await db
        .select()
        .from(quotePresets)
        .where(eq(quotePresets.id, input.presetId))
        .limit(1);
      if (!preset?.active || preset.categoryId !== input.categoryId)
        throw notFound("Quote preset not found for this category.");
      const rows = await db
        .select()
        .from(quotePresetLines)
        .where(eq(quotePresetLines.presetId, preset.id))
        .orderBy(asc(quotePresetLines.sort));
      presetLines = rows.map((line, index) => ({
        entryNo: index + 1,
        title: line.title,
        description: line.description,
        kind: line.kind as QuoteLineInput["kind"],
        qtyX1000: line.qtyX1000,
        unit: line.unit,
        unitAmountMinor: line.unitAmountMinor,
        pctOfGrossBp: line.pctOfGrossBp,
        whtApplies: line.whtApplies,
        etimsRequired: line.etimsRequired,
        included: line.includedByDefault,
        placeholder: line.placeholder,
      }));
    }
    this.calculate(presetLines, rates, snapshot.points);
    const year = new Date().getFullYear();
    const quoteId = await db.transaction(async (tx) => {
      await tx
        .insert(quoteCounters)
        .values({ year, nextNumber: 1 })
        .onDuplicateKeyUpdate({ set: { updatedAt: new Date() } });
      const [counter] = await tx
        .select()
        .from(quoteCounters)
        .where(eq(quoteCounters.year, year))
        .limit(1)
        .for("update");
      if (!counter) throw new Error("Quote number counter unavailable");
      const number = `QT-${year}-${String(counter.nextNumber).padStart(4, "0")}`;
      await tx
        .update(quoteCounters)
        .set({ nextNumber: counter.nextNumber + 1, updatedAt: new Date() })
        .where(eq(quoteCounters.year, year));
      const inserted = await tx.insert(quotes).values({
        number,
        title: input.title,
        clientName: input.clientName ?? null,
        categoryId: input.categoryId,
        presetId: input.presetId ?? null,
        ratesSnapshot: JSON.stringify(rates),
        partnerSnapshot: JSON.stringify(snapshot),
        createdBy: actor.id,
      });
      const created = (inserted as { insertId?: number }).insertId;
      const [row] = await tx
        .select({ id: quotes.id })
        .from(quotes)
        .where(eq(quotes.number, number))
        .limit(1);
      if (!row) throw new Error("Quote insert did not return an identifier");
      if (presetLines.length) await this.replaceLines(tx, row.id, presetLines);
      await tx.insert(quoteEvents).values({ quoteId: row.id, event: "created", actorId: actor.id });
      void created;
      return row.id;
    });
    await this.audit.record({
      actor,
      action: "quotes.created",
      targetType: "quote",
      targetId: quoteId,
      details: { titleLength: input.title.length, lineCount: presetLines.length },
      client,
    });
    return this.get(quoteId);
  }

  private async replaceLines(
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    id: string,
    lines: QuoteLineInput[],
  ) {
    await tx.delete(quoteLines).where(eq(quoteLines.quoteId, id));
    if (!lines.length) return;
    const ratesRow = await tx
      .select({ ratesSnapshot: quotes.ratesSnapshot, partnerSnapshot: quotes.partnerSnapshot })
      .from(quotes)
      .where(eq(quotes.id, id))
      .limit(1);
    if (!ratesRow[0]) throw notFound("Quote not found.");
    const rates = JSON.parse(ratesRow[0].ratesSnapshot) as Rates;
    const partnerRows = (JSON.parse(ratesRow[0].partnerSnapshot) as { points: PartnerPoints[] })
      .points;
    const waterfall = this.calculate(lines, rates, partnerRows);
    const gross = waterfall.grossMinor;
    await tx.insert(quoteLines).values(
      lines.map((line, index) => {
        const lineTotal =
          line.pctOfGrossBp == null
            ? Number((BigInt(line.unitAmountMinor) * BigInt(line.qtyX1000)) / 1000n)
            : Math.round((gross * line.pctOfGrossBp) / 10000);
        const credit = line.kind === "revenue" ? lineTotal : 0;
        const debit = line.kind === "revenue" ? 0 : lineTotal;
        return {
          quoteId: id,
          entryNo: line.entryNo ?? index + 1,
          sort: index + 1,
          title: line.title,
          description: line.description ?? null,
          kind: line.kind,
          qtyX1000: line.qtyX1000,
          unit: line.unit,
          unitAmountMinor: line.unitAmountMinor,
          pctOfGrossBp: line.pctOfGrossBp ?? null,
          debitMinor: debit,
          creditMinor: credit,
          whtApplies: line.whtApplies,
          etimsReminder: line.etimsRequired,
          etimsRef: line.etimsRef ?? null,
          included: line.included,
          placeholder: line.placeholder,
          note: line.note ?? null,
        };
      }),
    );
  }

  async save(id: string, input: QuoteSaveInput, actor: AuthUser, client?: ClientInfo) {
    const [existing] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    if (!existing) throw notFound("Quote not found.");
    if (existing.version !== input.version)
      throw conflict(
        "QUOTE_VERSION_CONFLICT",
        `Quote changed since version ${input.version}; current version is ${existing.version}.`,
      );
    if (existing.lockedAt) {
      const oldLines = await db
        .select()
        .from(quoteLines)
        .where(eq(quoteLines.quoteId, id))
        .orderBy(asc(quoteLines.sort));
      const sameLines =
        oldLines.length === input.lines.length &&
        oldLines.every((line, index) => {
          const next = input.lines[index];
          return (
            !!next &&
            line.title === next.title &&
            line.description === (next.description ?? null) &&
            line.kind === next.kind &&
            line.qtyX1000 === next.qtyX1000 &&
            line.unit === next.unit &&
            line.unitAmountMinor === next.unitAmountMinor &&
            line.pctOfGrossBp === (next.pctOfGrossBp ?? null) &&
            line.whtApplies === next.whtApplies &&
            line.etimsReminder === next.etimsRequired &&
            line.etimsRef === (next.etimsRef ?? null) &&
            line.included === next.included &&
            line.placeholder === next.placeholder &&
            line.note === (next.note ?? null)
          );
        });
      if (
        input.title !== existing.title ||
        (input.clientName ?? null) !== existing.clientName ||
        !sameLines
      )
        throw conflict(
          "QUOTE_LOCKED",
          "Locked quotes allow notes changes only. Reopen the quote first.",
        );
    }
    const rates = JSON.parse(existing.ratesSnapshot) as Rates;
    const snapshot = JSON.parse(existing.partnerSnapshot) as { points: PartnerPoints[] };
    this.calculate(input.lines, rates, snapshot.points);
    if (existing.lockedAt) {
      const [result] = await db
        .update(quotes)
        .set({ notes: input.notes ?? null, version: existing.version + 1 })
        .where(and(eq(quotes.id, id), eq(quotes.version, input.version)));
      if (Number((result as { affectedRows?: number }).affectedRows ?? 0) !== 1)
        throw conflict(
          "QUOTE_VERSION_CONFLICT",
          "Quote changed while saving; reload the current version.",
        );
    } else {
      await db.transaction(async (tx) => {
        const [result] = await tx
          .update(quotes)
          .set({
            title: input.title,
            clientName: input.clientName ?? null,
            notes: input.notes ?? null,
            version: existing.version + 1,
          })
          .where(and(eq(quotes.id, id), eq(quotes.version, input.version)));
        if (Number((result as { affectedRows?: number }).affectedRows ?? 0) !== 1)
          throw conflict(
            "QUOTE_VERSION_CONFLICT",
            "Quote changed while saving; reload the current version.",
          );
        await this.replaceLines(tx, id, input.lines);
        await tx.insert(quoteEvents).values({ quoteId: id, event: "edited", actorId: actor.id });
      });
    }
    await this.audit.record({
      actor,
      action: "quotes.saved",
      targetType: "quote",
      targetId: id,
      details: { version: existing.version + 1, lineCount: input.lines.length },
      client,
    });
    return this.get(id);
  }

  async changeStatus(id: string, input: QuoteStatusInput, actor: AuthUser, client?: ClientInfo) {
    const [quote] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    if (!quote) throw notFound("Quote not found.");
    if (quote.lockedAt)
      throw conflict("QUOTE_LOCKED", "Reopen the quote before changing its status.");
    const lockedAt = input.status === "won" || input.status === "lost" ? new Date() : null;
    await db.transaction(async (tx) => {
      await tx
        .update(quotes)
        .set({ status: input.status, lockedAt, version: quote.version + 1 })
        .where(eq(quotes.id, id));
      await tx
        .insert(quoteEvents)
        .values({ quoteId: id, event: "status", reason: input.reason ?? null, actorId: actor.id });
    });
    await this.audit.record({
      actor,
      action: "quotes.status_changed",
      targetType: "quote",
      targetId: id,
      details: { status: input.status, reasonProvided: !!input.reason },
      client,
    });
    return this.get(id);
  }

  async reopen(id: string, reason: string, actor: AuthUser, client?: ClientInfo) {
    const [quote] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    if (!quote) throw notFound("Quote not found.");
    if (!quote.lockedAt) throw conflict("QUOTE_NOT_LOCKED", "This quote is not locked.");
    await db.transaction(async (tx) => {
      await tx
        .update(quotes)
        .set({ status: "draft", lockedAt: null, version: quote.version + 1 })
        .where(eq(quotes.id, id));
      await tx
        .insert(quoteEvents)
        .values({ quoteId: id, event: "reopened", reason, actorId: actor.id });
    });
    await this.audit.record({
      actor,
      action: "quotes.reopened",
      targetType: "quote",
      targetId: id,
      details: { reason },
      client,
    });
    return this.get(id);
  }

  async recalculate(id: string, actor: AuthUser, client?: ClientInfo) {
    const [quote] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    if (!quote) throw notFound("Quote not found.");
    if (quote.status !== "draft" || quote.lockedAt)
      throw conflict("QUOTE_NOT_DRAFT", "Only draft quotes can be recalculated.");
    const rates = await this.currentRates();
    const snapshot = await this.activePartnerSnapshot();
    await db.transaction(async (tx) => {
      const [result] = await tx
        .update(quotes)
        .set({
          ratesSnapshot: JSON.stringify(rates),
          partnerSnapshot: JSON.stringify(snapshot),
          version: quote.version + 1,
        })
        .where(and(eq(quotes.id, id), eq(quotes.version, quote.version)));
      if (Number((result as { affectedRows?: number }).affectedRows ?? 0) !== 1)
        throw conflict(
          "QUOTE_VERSION_CONFLICT",
          "Quote changed while recalculating; reload the current version.",
        );
      await tx
        .insert(quoteEvents)
        .values({ quoteId: id, event: "recalculated", actorId: actor.id });
    });
    await this.audit.record({
      actor,
      action: "quotes.recalculated",
      targetType: "quote",
      targetId: id,
      details: { version: quote.version + 1 },
      client,
    });
    return this.get(id);
  }

  async duplicate(id: string, actor: AuthUser, client?: ClientInfo) {
    const old = await this.get(id);
    const created = await this.create(
      {
        title: `${old.title} (copy)`,
        clientName: old.clientName,
        categoryId: old.categoryId,
        blank: true,
      },
      actor,
      client,
    );
    return this.save(
      created.id,
      {
        version: created.version,
        title: created.title,
        clientName: created.clientName,
        notes: old.notes,
        lines: old.lines.map((line) => ({
          title: line.title,
          description: line.description,
          kind: line.kind as QuoteLineInput["kind"],
          qtyX1000: line.qtyX1000,
          unit: line.unit,
          unitAmountMinor: line.unitAmountMinor,
          pctOfGrossBp: line.pctOfGrossBp,
          whtApplies: line.whtApplies,
          etimsRequired: line.etimsReminder,
          etimsRef: line.etimsRef,
          included: line.included,
          placeholder: line.placeholder,
          note: line.note,
        })),
      },
      actor,
      client,
    );
  }

  async solve(id: string, target: QuoteTargetInput) {
    const quote = await this.get(id);
    const rates = JSON.parse(quote.ratesSnapshot) as Rates;
    const snapshot = JSON.parse(quote.partnerSnapshot) as { points: PartnerPoints[] };
    const lines: QuoteLineInput[] = quote.lines.map((line) => ({
      title: line.title,
      description: line.description,
      kind: line.kind as QuoteLineInput["kind"],
      qtyX1000: line.qtyX1000,
      unit: line.unit,
      unitAmountMinor: line.unitAmountMinor,
      pctOfGrossBp: line.pctOfGrossBp,
      whtApplies: line.whtApplies,
      etimsRequired: line.etimsReminder,
      included: line.included,
      placeholder: line.placeholder,
    }));
    try {
      return solveForTarget(lines.map(toEngine), rates, snapshot.points, target);
    } catch (error) {
      throw badRequest(
        "SOLVE_FAILED",
        error instanceof Error ? error.message : "Could not solve quote target.",
      );
    }
  }

  async bulkPaste(id: string, input: QuoteBulkInput, actor: AuthUser, client?: ClientInfo) {
    const quote = await this.get(id);
    if (quote.version !== input.version)
      throw conflict("QUOTE_VERSION_CONFLICT", `Current quote version is ${quote.version}.`);
    const parsed: QuoteLineInput[] = [];
    const allowed = new Set([
      "revenue",
      "bdp_commission",
      "developer_fee",
      "external_crew",
      "hard_cost",
      "other_expense",
    ]);
    const rows = input.tsv
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .filter((row) => row.length > 0);
    if (!rows.length || rows.length > 300)
      throw badRequest("INVALID_TSV", "Paste between 1 and 300 ledger rows.");
    for (const [index, row] of rows.entries()) {
      const cells = row.split("\t");
      if (cells.length !== 5)
        throw badRequest(
          "INVALID_TSV",
          `Row ${index + 1} must have title, description, kind, quantity and unit amount.`,
        );
      const [title, description, kind, qtyRaw, amountRaw] = cells;
      const qtyX1000 = parseQtyX1000(qtyRaw ?? "");
      const unitAmountMinor = parseMoneyMinor(amountRaw ?? "");
      if (
        !title?.trim() ||
        title.length > 255 ||
        (description?.length ?? 0) > 10000 ||
        !allowed.has(kind ?? "") ||
        qtyX1000 == null ||
        unitAmountMinor == null
      )
        throw badRequest(
          "INVALID_TSV",
          `Row ${index + 1} contains an invalid title, description, kind, quantity or amount.`,
        );
      parsed.push({
        title: title.trim(),
        description: description || null,
        kind: kind as QuoteLineInput["kind"],
        qtyX1000,
        unit: "unit",
        unitAmountMinor,
        whtApplies: false,
        etimsRequired: false,
        included: true,
        placeholder: false,
      });
    }
    const existing: QuoteLineInput[] = quote.lines.map((line) => ({
      id: line.id,
      entryNo: line.entryNo,
      title: line.title,
      description: line.description,
      kind: line.kind as QuoteLineInput["kind"],
      qtyX1000: line.qtyX1000,
      unit: line.unit,
      unitAmountMinor: line.unitAmountMinor,
      pctOfGrossBp: line.pctOfGrossBp,
      whtApplies: line.whtApplies,
      etimsRequired: line.etimsReminder,
      etimsRef: line.etimsRef,
      included: line.included,
      placeholder: line.placeholder,
      note: line.note,
    }));
    existing.splice(input.startIndex, 0, ...parsed);
    return this.save(
      id,
      {
        version: input.version,
        title: quote.title,
        clientName: quote.clientName,
        notes: quote.notes,
        lines: existing.slice(0, 300),
      },
      actor,
      client,
    );
  }

  async renumber(id: string, version: number, actor: AuthUser, client?: ClientInfo) {
    const quote = await this.get(id);
    if (quote.version !== version)
      throw conflict("QUOTE_VERSION_CONFLICT", `Current quote version is ${quote.version}.`);
    if (quote.lockedAt) throw conflict("QUOTE_LOCKED", "Reopen the quote before renumbering.");
    await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(quotes)
        .set({ version: version + 1 })
        .where(and(eq(quotes.id, id), eq(quotes.version, version)));
      if (Number((updated as { affectedRows?: number }).affectedRows ?? 0) !== 1)
        throw conflict("QUOTE_VERSION_CONFLICT", "Quote changed while renumbering.");
      for (const [index, line] of quote.lines.entries())
        await tx
          .update(quoteLines)
          .set({ entryNo: index + 1 })
          .where(eq(quoteLines.id, line.id));
      await tx.insert(quoteEvents).values({ quoteId: id, event: "renumbered", actorId: actor.id });
    });
    await this.audit.record({
      actor,
      action: "quotes.renumbered",
      targetType: "quote",
      targetId: id,
      details: { lineCount: quote.lines.length },
      client,
    });
    return this.get(id);
  }

  async applySolve(id: string, input: QuoteApplySolveInput, actor: AuthUser, client?: ClientInfo) {
    const quote = await this.get(id);
    if (quote.version !== input.version)
      throw conflict("QUOTE_VERSION_CONFLICT", `Current quote version is ${quote.version}.`);
    if (quote.lockedAt) throw conflict("QUOTE_LOCKED", "Reopen the quote before applying a solve.");
    const solved = await this.solve(id, input.target);
    const lines: QuoteLineInput[] = quote.lines.map((line) => ({
      id: line.id,
      entryNo: line.entryNo,
      title: line.title,
      description: line.description,
      kind: line.kind as QuoteLineInput["kind"],
      qtyX1000: line.qtyX1000,
      unit: line.unit,
      unitAmountMinor: line.unitAmountMinor,
      pctOfGrossBp: line.pctOfGrossBp,
      whtApplies: line.whtApplies,
      etimsRequired: line.etimsReminder,
      etimsRef: line.etimsRef,
      included: line.included,
      placeholder: line.placeholder,
      note: line.note,
    }));
    const revenues = lines.filter((line) => line.kind === "revenue");
    if (input.mode === "one_line") {
      const selected = revenues.find((line) => line.id === input.lineId);
      if (!selected) throw badRequest("INVALID_REVENUE_LINE", "Choose an existing revenue line.");
      for (const line of revenues) {
        line.qtyX1000 = 1000;
        line.unitAmountMinor = line.id === input.lineId ? solved.requiredGrossMinor : 0;
        line.pctOfGrossBp = null;
      }
    } else {
      if (!revenues.length) {
        lines.unshift({
          title: "Revenue",
          kind: "revenue",
          qtyX1000: 1000,
          unit: "unit",
          unitAmountMinor: solved.requiredGrossMinor,
          whtApplies: false,
          etimsRequired: false,
          included: true,
          placeholder: false,
        });
      } else {
        const base = revenues.map((line) =>
          Math.max(0, Math.round((line.unitAmountMinor * line.qtyX1000) / 1000)),
        );
        const total = base.reduce((sum, value) => sum + value, 0);
        let remaining = solved.requiredGrossMinor;
        revenues.forEach((line, index) => {
          const amount =
            index === revenues.length - 1
              ? remaining
              : total
                ? Math.floor((solved.requiredGrossMinor * (base[index] ?? 0)) / total)
                : 0;
          line.qtyX1000 = 1000;
          line.unitAmountMinor = amount;
          line.pctOfGrossBp = null;
          remaining -= amount;
        });
      }
    }
    return this.save(
      id,
      {
        version: input.version,
        title: quote.title,
        clientName: quote.clientName,
        notes: quote.notes,
        lines,
      },
      actor,
      client,
    );
  }

  async exportFile(
    id: string,
    format: "pdf" | "csv",
    view: "internal" | "client",
    actor: AuthUser,
    client?: ClientInfo,
  ) {
    const quote = await this.get(id);
    if (view === "client" && format !== "pdf")
      throw badRequest("INVALID_EXPORT", "Client view is available as PDF only.");
    let body: Buffer;
    let contentType: string;
    let extension: string;
    if (format === "csv") {
      const header = [
        "Entry No",
        "Title",
        "Details",
        "Kind",
        "Qty",
        "Unit",
        "Unit amount",
        "Debit",
        "Credit",
      ];
      const rows = quote.lines.map((line) => [
        line.entryNo,
        line.title,
        line.description ?? "",
        line.kind,
        line.qtyX1000 / 1000,
        line.unit,
        line.unitAmountMinor / 100,
        line.debitMinor / 100,
        line.creditMinor / 100,
      ]);
      body = Buffer.from(
        [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n"),
        "utf8",
      );
      contentType = "text/csv; charset=utf-8";
      extension = "csv";
    } else {
      const result = quote.waterfall;
      const lines = quote.lines.filter(
        (line) => view === "internal" || (line.kind === "revenue" && line.included),
      );
      const rates = JSON.parse(quote.ratesSnapshot) as Rates;
      if (view === "client") {
        const company = String((await getSetting("finance.companyLegalName")) ?? "");
        const address = String((await getSetting("finance.companyAddress")) ?? "");
        const pin = String((await getSetting("finance.companyPin")) ?? "");
        const terms = String(await getSetting("finance.quoteTerms"));
        const validity = Number(await getSetting("finance.quoteValidityDays"));
        body = await renderPdf((doc) => {
          pdfTitle(doc, company || "Quotation", quote.number);
          if (address) para(doc, "Address", address);
          if (pin) para(doc, "PIN", pin);
          if (quote.clientName) para(doc, "Prepared for", quote.clientName);
          para(doc, "Project", quote.title);
          heading(doc, "Scope and fees");
          table(
            doc,
            [
              { key: "title", label: "Description", width: 280 },
              { key: "qty", label: "Qty", width: 55, align: "right" },
              { key: "unit", label: "Unit", width: 55 },
              { key: "price", label: "Unit price", width: 70, align: "right" },
              { key: "total", label: "Total", width: 85, align: "right" },
            ],
            lines.map((line) => ({
              title: line.title,
              qty: (line.qtyX1000 / 1000).toString(),
              unit: line.unit,
              price: moneyText(line.unitAmountMinor),
              total: moneyText(line.creditMinor),
            })),
          );
          para(doc, "Subtotal", moneyText(result.grossMinor));
          if (rates.vatEnabled)
            para(doc, `VAT (${(rates.vatBp / 100).toFixed(2)}%)`, moneyText(result.vatMinor));
          heading(doc, `Total: ${moneyText(result.clientTotalMinor)}`);
          para(doc, "Validity", `This quotation is valid for ${validity} days.`);
          para(doc, "Terms", terms);
        });
      } else {
        body = await renderPdf((doc) => {
          pdfTitle(doc, `Internal quote ${quote.number}`, `${quote.title} · ${quote.status}`);
          if (quote.clientName) para(doc, "Client", quote.clientName);
          heading(doc, "Ledger");
          table(
            doc,
            [
              { key: "no", label: "Entry", width: 38 },
              { key: "title", label: "Title", width: 145 },
              { key: "details", label: "Details", width: 170 },
              { key: "debit", label: "Debit", width: 80, align: "right" },
              { key: "credit", label: "Credit", width: 82, align: "right" },
            ],
            lines.map((line) => ({
              no: line.entryNo,
              title: line.title,
              details: line.description ?? "",
              debit: moneyText(line.debitMinor),
              credit: moneyText(line.creditMinor),
            })),
          );
          heading(doc, "Waterfall");
          for (const [label, amount] of [
            ["Gross revenue", result.grossMinor],
            ["Contractor costs", result.contractorTotalMinor],
            ["Contractor WHT memo", result.contractorWhtMemoMinor],
            ["Hard costs", result.hardCostsMinor],
            ["Taxable profit", result.taxableProfitMinor],
            ["Corporate tax", result.corpTaxMinor],
            ["Net after tax", result.netAfterTaxMinor],
            ["Company vault", result.vaultMinor],
            ["Distributable", result.distributableMinor],
            ["Dividend WHT", result.dividendWhtMinor],
            ["Net cash", result.netCashMinor],
          ] as const)
            para(doc, label, moneyText(amount));
          for (const partner of result.partnerSplit)
            para(
              doc,
              `${partner.code} (${(partner.shareBp / 100).toFixed(2)}%)`,
              moneyText(partner.netMinor),
            );
        });
      }
      contentType = "application/pdf";
      extension = "pdf";
    }
    await db.insert(quoteEvents).values({
      quoteId: id,
      event: "exported",
      data: JSON.stringify({ format, view }),
      actorId: actor.id,
    });
    await this.audit.record({
      actor,
      action: "quotes.exported",
      targetType: "quote",
      targetId: id,
      details: { format, view },
      client,
    });
    return { body, contentType, filename: `${quote.number}-${view}.${extension}` };
  }
}
