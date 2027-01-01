import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import dotenv from "../packages/db/node_modules/dotenv/dist/index.cjs";
import mysql from "../packages/db/node_modules/mysql2/promise.js";

dotenv.config({ path: path.resolve(import.meta.dir, "../.env") });
const base = process.env.DATABASE_URL;
const rootPassword = process.env.DB_ROOT_PASSWORD;
if (!base || !rootPassword) throw new Error("DATABASE_URL and DB_ROOT_PASSWORD are required.");
const baseUrl = new URL(base);
const allowed = new Set(["localhost", "127.0.0.1", "::1"]);
if (!allowed.has(baseUrl.hostname.replace(/^\[|\]$/g, "")) || process.env.NODE_ENV === "production")
  throw new Error("Refusing to create scratch databases outside local development.");
const scratch = (label: string) =>
  `cyneform_phase14b_${label}_${Date.now()}_${randomBytes(2).toString("hex")}`;
const adminUrl = new URL(base);
adminUrl.username = "root";
adminUrl.password = rootPassword;
const makeDb = async (name: string) => {
  const admin = await mysql.createConnection(adminUrl.toString());
  try {
    await admin.query(
      `CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await admin.end();
  }
};
const dropDb = async (name: string) => {
  const admin = await mysql.createConnection(adminUrl.toString());
  try {
    await admin.query(`DROP DATABASE IF EXISTS \`${name}\``);
  } finally {
    await admin.end();
  }
};
const splitSql = (sql: string) =>
  sql
    .split("--> statement-breakpoint")
    .map((item) => item.trim())
    .filter(Boolean);
const migrationsDir = path.resolve(import.meta.dir, "../packages/db/drizzle");
const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter((file) => /^\d{4}_.+\.sql$/.test(file))
  .sort();
const targetFile = "0017_phase14_partners_quotes.sql";
const targetSql = fs.readFileSync(path.join(migrationsDir, targetFile), "utf8");

// First expose any raw SQL error by applying the known-good prefix, then 0017 statement by statement.
const debugDb = scratch("debug");
await makeDb(debugDb);
try {
  const debugUrl = new URL(adminUrl);
  debugUrl.pathname = `/${debugDb}`;
  const connection = await mysql.createConnection(debugUrl.toString());
  try {
    for (const file of migrationFiles.filter((name) => name < targetFile)) {
      const statements = splitSql(fs.readFileSync(path.join(migrationsDir, file), "utf8"));
      for (const statement of statements) await connection.query(statement);
    }
    const statements = splitSql(targetSql);
    for (const [index, statement] of statements.entries()) {
      try {
        await connection.query(statement);
      } catch (error) {
        const e = error as { code?: string; errno?: number; sqlMessage?: string; message?: string };
        console.error(
          JSON.stringify(
            {
              statement: index + 1,
              preview: statement.slice(0, 200),
              code: e.code,
              errno: e.errno,
              sqlMessage: e.sqlMessage ?? e.message,
            },
            null,
            2,
          ),
        );
        throw error;
      }
    }
    console.log(`Statement-by-statement 0017 check passed (${statements.length} statements).`);
  } finally {
    await connection.end();
  }
} finally {
  await dropDb(debugDb);
}

// Then prove the full 0000-to-0017 Drizzle chain and an idempotent second invocation.
const chainDb = scratch("chain");
await makeDb(chainDb);
try {
  const chainUrl = new URL(adminUrl);
  chainUrl.pathname = `/${chainDb}`;
  const env = {
    ...process.env,
    DATABASE_URL: chainUrl.toString(),
    DB_NAME: chainDb,
    DB_HOST: baseUrl.hostname.replace(/^\[|\]$/g, ""),
  };
  const run = () => {
    const result = spawnSync(process.execPath, ["run", "db:migrate"], {
      cwd: path.resolve(import.meta.dir, "../"),
      env,
      encoding: "utf8",
    });
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.status !== 0)
      throw new Error(`Drizzle chain migration failed (${result.status ?? result.signal}).`);
  };
  run();
  const checkUrl = new URL(chainUrl);
  const check = await mysql.createConnection(checkUrl.toString());
  try {
    const hash = createHash("sha256").update(targetSql).digest("hex");
    const [rows] = await check.query(
      "SELECT hash, created_at FROM __drizzle_migrations WHERE hash=?",
      [hash],
    );
    if (!(rows as unknown[]).length) throw new Error("0017 migration hash was not recorded.");
    for (const table of [
      "partners",
      "responsibility_schemes",
      "responsibility_items",
      "quote_categories",
      "quotes",
      "quote_lines",
      "quote_events",
      "quote_catalog_items",
      "quote_presets",
      "quote_preset_lines",
      "quote_counters",
    ]) {
      const [found] = await check.query(
        "SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?",
        [table],
      );
      if (Number((found as { n: number }[])[0]?.n) !== 1)
        throw new Error(`Missing Phase 14 table ${table}.`);
    }
  } finally {
    await check.end();
  }
  run();
  const rollbackConnection = await mysql.createConnection(checkUrl.toString());
  try {
    const rollbackSql = fs.readFileSync(
      path.resolve(import.meta.dir, "phase14-rollback.sql"),
      "utf8",
    );
    for (const statement of rollbackSql
      .split(";")
      .map((item) => item.trim())
      .filter(Boolean)) {
      await rollbackConnection.query(statement);
    }
    for (const table of [
      "partners",
      "responsibility_schemes",
      "responsibility_items",
      "quote_categories",
      "quotes",
      "quote_lines",
      "quote_events",
      "quote_catalog_items",
      "quote_presets",
      "quote_preset_lines",
      "quote_counters",
    ]) {
      const [found] = await rollbackConnection.query(
        "SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?",
        [table],
      );
      if (Number((found as { n: number }[])[0]?.n) !== 0)
        throw new Error(`Rollback left Phase 14 table ${table}.`);
    }
    const [migration] = await rollbackConnection.query(
      "SELECT COUNT(*) n FROM __drizzle_migrations WHERE created_at=1798588800000",
    );
    if (Number((migration as { n: number }[])[0]?.n) !== 0)
      throw new Error("Rollback left the Phase 14 migration marker.");
    const [permissions] = await rollbackConnection.query(
      "SELECT COUNT(*) n FROM permissions WHERE code IN ('partners.view','partners.manage','quotes.view','quotes.manage','quotes.settings')",
    );
    if (Number((permissions as { n: number }[])[0]?.n) !== 0)
      throw new Error("Rollback left Phase 14 permission rows.");
  } finally {
    await rollbackConnection.end();
  }
  console.log(
    "Fresh-chain, second no-op, and rollback checks passed; scratch database will be dropped.",
  );
} finally {
  await dropDb(chainDb);
}
