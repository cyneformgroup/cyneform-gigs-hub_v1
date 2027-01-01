import path from "node:path";
import dotenv from "../packages/db/node_modules/dotenv/dist/index.cjs";
import mysql from "../packages/db/node_modules/mysql2/promise.js";

dotenv.config({ path: path.resolve(import.meta.dir, "../.env") });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const connection = await mysql.createConnection(process.env.DATABASE_URL);
let deletedQuotes = 0;
let deletedUsers = 0;
try {
  await connection.beginTransaction();
  const [quoteRows] = await connection.execute(
    "SELECT id FROM quotes WHERE number LIKE 'ZZTEST-%' OR title LIKE 'ZZTEST-%' OR client_name LIKE 'ZZTEST-%'",
  );
  const quoteIds = (quoteRows as { id: string }[]).map((row) => row.id);
  for (const id of quoteIds) {
    await connection.execute("DELETE FROM quote_events WHERE quote_id=?", [id]);
    await connection.execute("DELETE FROM quote_lines WHERE quote_id=?", [id]);
    await connection.execute("DELETE FROM quotes WHERE id=?", [id]);
    deletedQuotes++;
  }
  const [schemeRows] = await connection.execute(
    "SELECT id FROM responsibility_schemes WHERE reason LIKE 'ZZTEST-%'",
  );
  for (const row of schemeRows as { id: string }[]) {
    await connection.execute("DELETE FROM responsibility_items WHERE scheme_id=?", [row.id]);
    await connection.execute("DELETE FROM responsibility_schemes WHERE id=?", [row.id]);
  }
  const [testPartners] = await connection.execute(
    "SELECT id FROM partners WHERE code LIKE 'ZZTEST-%'",
  );
  for (const row of testPartners as { id: string }[]) {
    await connection.execute("DELETE FROM responsibility_items WHERE partner_id=?", [row.id]);
    await connection.execute("DELETE FROM partners WHERE id=?", [row.id]);
  }
  const [presets] = await connection.execute(
    "SELECT id FROM quote_presets WHERE name LIKE 'ZZTEST-%'",
  );
  for (const row of presets as { id: string }[]) {
    await connection.execute("DELETE FROM quote_preset_lines WHERE preset_id=?", [row.id]);
    await connection.execute("DELETE FROM quote_presets WHERE id=?", [row.id]);
  }
  await connection.execute("DELETE FROM quote_catalog_items WHERE code LIKE 'ZZTEST-%'");
  await connection.execute("DELETE FROM quote_categories WHERE code LIKE 'ZZTEST-%'");
  const [userRows] = await connection.execute(
    "SELECT id FROM users WHERE business_email LIKE 'zztest.%'",
  );
  for (const row of userRows as { id: string }[]) {
    await connection.execute("DELETE FROM user_permission_overrides WHERE user_id=?", [row.id]);
    await connection.execute("DELETE FROM user_profiles WHERE user_id=?", [row.id]);
    await connection.execute("DELETE FROM users WHERE id=?", [row.id]);
    deletedUsers++;
  }
  await connection.commit();
} catch (error) {
  await connection.rollback();
  throw error;
} finally {
  await connection.end();
}
console.log(JSON.stringify({ deletedQuotes, deletedUsers }));
