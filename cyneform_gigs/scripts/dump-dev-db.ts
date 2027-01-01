import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import dotenv from "../packages/db/node_modules/dotenv/dist/index.cjs";
import mysql from "../packages/db/node_modules/mysql2/promise.js";

dotenv.config({ path: path.resolve(import.meta.dir, "../.env") });
const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) throw new Error("DATABASE_URL is required.");
const url = new URL(rawUrl);
const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, "")
  .replace(/\.\d{3}Z$/, "Z");
const outDir = path.resolve(import.meta.dir, `../backups/dev-before-phase14b-${stamp}`);
fs.mkdirSync(outDir, { recursive: true });
fs.chmodSync(path.dirname(outDir), 0o700);
fs.chmodSync(outDir, 0o700);
const connection = await mysql.createConnection(rawUrl);
const manifest: Record<string, unknown> = {
  createdAt: new Date().toISOString(),
  database,
  tables: [],
};
const manifestTables: Record<string, unknown>[] = [];
const safeFile = (value: string) => value.replace(/[^a-zA-Z0-9_.-]/g, "_");
const jsonLine = (value: unknown) =>
  `${JSON.stringify(value, (_key, item) =>
    Buffer.isBuffer(item) ? { $binaryBase64: item.toString("base64") } : item,
  )}\n`;

try {
  const [objects] = await connection.query("SHOW FULL TABLES");
  const key = Object.keys((objects as Record<string, unknown>[])[0] ?? {}).find((k) =>
    k.startsWith("Tables_in_"),
  );
  if (!key) throw new Error("No database tables/views found.");
  for (const object of objects as Record<string, unknown>[]) {
    const name = String(object[key]);
    const type = String(object.Table_type ?? "BASE TABLE");
    const escaped = `\`${name.replace(/`/g, "``")}\``;
    const [ddlRows] = await connection.query(
      type === "VIEW" ? `SHOW CREATE VIEW ${escaped}` : `SHOW CREATE TABLE ${escaped}`,
    );
    const ddlRow = (ddlRows as Record<string, unknown>[])[0];
    const ddl = String(ddlRow?.[type === "VIEW" ? "Create View" : "Create Table"] ?? "");
    if (!ddl) throw new Error(`SHOW CREATE returned no definition for ${name}`);
    fs.writeFileSync(path.join(outDir, `${safeFile(name)}.schema.sql`), `${ddl};\n`);
    let count = 0;
    if (type !== "VIEW") {
      const dataPath = path.join(outDir, `${safeFile(name)}.ndjson`);
      const stream = fs.createWriteStream(dataPath, { encoding: "utf8" });
      const batchSize = 500;
      let offset = 0;
      while (true) {
        const [rows] = await connection.query(`SELECT * FROM ${escaped} LIMIT ? OFFSET ?`, [
          batchSize,
          offset,
        ]);
        const batch = rows as Record<string, unknown>[];
        if (!batch.length) break;
        for (const row of batch) {
          if (!stream.write(jsonLine(row))) await once(stream, "drain");
        }
        count += batch.length;
        offset += batch.length;
      }
      const finished = once(stream, "finish");
      stream.end();
      await finished;
      fs.chmodSync(dataPath, 0o600);
    }
    fs.chmodSync(path.join(outDir, `${safeFile(name)}.schema.sql`), 0o600);
    manifestTables.push({ name, type, rows: type === "VIEW" ? null : count });
  }
  const [triggers] = await connection.query("SHOW TRIGGERS");
  const [procedures] = await connection.query("SHOW PROCEDURE STATUS WHERE Db = ?", [database]);
  const [functions] = await connection.query("SHOW FUNCTION STATUS WHERE Db = ?", [database]);
  const [events] = await connection.query(`SHOW EVENTS FROM \`${database.replace(/`/g, "``")}\``);
  const routinesPath = path.join(outDir, "routines-triggers-events.json");
  fs.writeFileSync(
    routinesPath,
    `${JSON.stringify({ triggers, procedures, functions, events }, null, 2)}\n`,
  );
  fs.chmodSync(routinesPath, 0o600);
  manifest.tables = manifestTables;
  const manifestPath = path.join(outDir, "manifest.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.chmodSync(manifestPath, 0o600);
} finally {
  await connection.end();
}
const bytes = (folder: string): number =>
  fs.readdirSync(folder, { withFileTypes: true }).reduce((total, entry) => {
    const file = path.join(folder, entry.name);
    return total + (entry.isDirectory() ? bytes(file) : fs.statSync(file).size);
  }, 0);
console.log(
  JSON.stringify({
    directory: path.relative(path.resolve(import.meta.dir, ".."), outDir),
    files: fs.readdirSync(outDir).length,
    bytes: bytes(outDir),
    tables: manifestTables.length,
  }),
);
