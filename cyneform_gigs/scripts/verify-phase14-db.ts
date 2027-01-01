import "../apps/api/node_modules/reflect-metadata/Reflect.js";
import type { AuthUser } from "../apps/api/src/access/auth-user";
import type { AuditService } from "../apps/api/src/audit/audit.service";
import { QuotesService } from "../apps/api/src/quotes/quotes.service";
import dotenv from "../packages/db/node_modules/dotenv/dist/index.cjs";
import mysql from "../packages/db/node_modules/mysql2/promise.js";
import { pool } from "../packages/db/src/client.ts";

dotenv.config({ path: `${import.meta.dir}/../.env` });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const connection = await mysql.createConnection(process.env.DATABASE_URL);
const auditActions: string[] = [];
const service = new QuotesService({
  record: async ({ action }: { action: string }) => {
    auditActions.push(action);
  },
} as unknown as AuditService);
let quoteId: string | undefined;
let presetId: string | undefined;
let itemId: string | undefined;
let categoryId: string | undefined;

try {
  const [users] = await connection.query(
    "SELECT u.id FROM users u JOIN roles r ON r.id=u.role_id WHERE r.code='super_admin' ORDER BY u.created_at LIMIT 1",
  );
  const actorId = (users as { id: string }[])[0]?.id;
  if (!actorId) throw new Error("A development super_admin is required for this acceptance run.");
  const actor = {
    id: actorId,
    role: "super_admin",
    sessionId: "ZZTEST-session",
    permissions: new Set(["quotes.view", "quotes.manage", "quotes.settings"]),
  } as AuthUser;

  const categoryCode = `ZZTEST-CAT-${Date.now().toString(36).toUpperCase()}`;
  await service.saveCategory(
    { code: categoryCode, name: "ZZTEST Acceptance", sort: 9999, active: true },
    actor,
  );
  const [category] = await connection.query("SELECT id FROM quote_categories WHERE code=?", [
    categoryCode,
  ]);
  categoryId = (category as { id: string }[])[0]?.id;
  if (!categoryId) throw new Error("Category creation did not persist.");

  const itemCode = `ZZTEST-ITEM-${Date.now().toString(36).toUpperCase()}`;
  await service.saveCatalogItem(
    {
      code: itemCode,
      categoryId,
      title: "ZZTEST Scope line",
      kind: "revenue",
      defaultQtyX1000: 1000,
      unit: "unit",
      unitAmountMinor: 120000,
      whtApplies: false,
      etimsRequired: false,
      placeholder: true,
      active: true,
      sort: 9999,
    },
    actor,
  );
  const [items] = await connection.query("SELECT id FROM quote_catalog_items WHERE code=?", [
    itemCode,
  ]);
  itemId = (items as { id: string }[])[0]?.id;
  if (!itemId) throw new Error("Catalog item creation did not persist.");

  const presetName = `ZZTEST-PRESET-${Date.now().toString(36).toUpperCase()}`;
  await service.savePreset(
    {
      categoryId,
      name: presetName,
      active: true,
      sort: 9999,
      lines: [
        {
          catalogItemId: itemId,
          title: "ZZTEST Scope line",
          kind: "revenue",
          qtyX1000: 1000,
          unit: "unit",
          unitAmountMinor: 120000,
          whtApplies: false,
          etimsRequired: false,
          included: true,
          placeholder: true,
        },
      ],
    },
    actor,
  );
  const [presets] = await connection.query(
    "SELECT id FROM quote_presets WHERE category_id=? AND name=?",
    [categoryId, presetName],
  );
  presetId = (presets as { id: string }[])[0]?.id;
  if (!presetId) throw new Error("Preset creation did not persist.");

  const quote = await service.create(
    {
      title: "ZZTEST Phase 14B service acceptance",
      clientName: "ZZTEST Client",
      categoryId,
      presetId,
    },
    actor,
  );
  quoteId = quote.id;
  if (quote.lines.length !== 1) throw new Error("Preset line was not copied into the quote.");
  const imported = await service.bulkPaste(
    quote.id,
    {
      version: quote.version,
      startIndex: 1,
      tsv: "ZZTEST Additional scope\tAcceptance row\trevenue\t2\t150.00",
    },
    actor,
  );
  if (imported.lines.length !== 2) throw new Error("TSV import did not append the new row.");
  const renumbered = await service.renumber(quote.id, imported.version, actor);
  if (renumbered.lines.some((line, index) => line.entryNo !== index + 1))
    throw new Error("Quote renumber did not produce contiguous entry numbers.");

  let staleConflict = false;
  try {
    await service.save(
      quote.id,
      {
        version: quote.version,
        title: quote.title,
        clientName: quote.clientName,
        lines: [],
      },
      actor,
    );
  } catch (error) {
    staleConflict = error instanceof Error && error.message.includes("version");
  }
  if (!staleConflict) throw new Error("Stale quote version was not rejected.");

  const internalCsv = await service.exportFile(quote.id, "csv", "internal", actor);
  const clientPdf = await service.exportFile(quote.id, "pdf", "client", actor);
  if (!internalCsv.body.toString("utf8").includes("ZZTEST Additional scope"))
    throw new Error("Internal CSV export omitted the imported quote line.");
  if (!clientPdf.body.subarray(0, 5).equals(Buffer.from("%PDF-")))
    throw new Error("Client PDF export did not return a PDF document.");

  const won = await service.changeStatus(quote.id, { status: "won" }, actor);
  const reopened = await service.reopen(quote.id, "ZZTEST acceptance reopen", actor);
  if (won.status !== "won" || reopened.status !== "draft" || reopened.lockedAt)
    throw new Error("Quote status lock and reasoned reopen did not complete.");
  const adminCatalog = await service.catalogAdmin();
  if (!adminCatalog.categories.some((row) => row.id === categoryId))
    throw new Error("Catalog administration did not return the saved category.");
  if (
    ![
      "quotes.category_created",
      "quotes.catalog_item_created",
      "quotes.preset_created",
      "quotes.created",
      "quotes.saved",
      "quotes.renumbered",
      "quotes.status_changed",
      "quotes.reopened",
      "quotes.exported",
    ].every((action) => auditActions.includes(action))
  )
    throw new Error(`Expected audit actions were not recorded: ${auditActions.join(", ")}`);

  console.log(
    JSON.stringify({
      category: "passed",
      catalogItem: "passed",
      preset: "passed",
      quoteCreateAndPresetCopy: "passed",
      tsvBulkPaste: "passed",
      optimisticVersionConflict: "passed",
      renumber: "passed",
      csvExport: "passed",
      clientPdf: "passed",
      lifecycle: "passed",
      auditActions,
    }),
  );
} finally {
  if (quoteId) {
    await connection.execute("DELETE FROM quote_events WHERE quote_id=?", [quoteId]);
    await connection.execute("DELETE FROM quote_lines WHERE quote_id=?", [quoteId]);
    await connection.execute("DELETE FROM quotes WHERE id=?", [quoteId]);
  }
  if (presetId) {
    await connection.execute("DELETE FROM quote_preset_lines WHERE preset_id=?", [presetId]);
    await connection.execute("DELETE FROM quote_presets WHERE id=?", [presetId]);
  }
  if (itemId) await connection.execute("DELETE FROM quote_catalog_items WHERE id=?", [itemId]);
  if (categoryId) await connection.execute("DELETE FROM quote_categories WHERE id=?", [categoryId]);
  await connection.end();
  await pool.end();
}
