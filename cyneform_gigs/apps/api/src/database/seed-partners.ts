import "reflect-metadata";
import { SETTINGS } from "@cyneform/validators";
import { createPool } from "mysql2/promise";
import { env } from "../config/env";
import { seedPartners } from "../partners/partners.seed";
import { seedQuotes } from "../quotes/quotes.seed";

const pool = createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "cyneform",
  timezone: "Z",
  connectionLimit: 2,
});

try {
  const connection = await pool.getConnection();
  try {
    const seeded = await seedPartners(connection);
    await seedQuotes(connection);
    const permissions = [
      ["partners.view", "partners", "View partner responsibility points"],
      ["partners.manage", "partners", "Manage partners and responsibility schemes"],
      ["quotes.view", "quotes", "View quote ledgers"],
      ["quotes.manage", "quotes", "Create and manage quotes"],
      ["quotes.settings", "quotes", "Manage quote presets, catalog and finance rates"],
    ] as const;
    for (const [code, module, description] of permissions) {
      await connection.execute(
        "INSERT INTO permissions (id,code,module,description,super_admin_only) VALUES (UUID(),?,?,?,false) ON DUPLICATE KEY UPDATE code=VALUES(code)",
        [code, module, description],
      );
    }
    await connection.execute(
      "INSERT IGNORE INTO role_permissions (role_id,permission_id) SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN ('partners.view','partners.manage','quotes.view','quotes.manage','quotes.settings') WHERE r.code IN ('super_admin','admin')",
    );
    for (const setting of SETTINGS.filter(
      (item) => item.key === "team.enabled" || item.key.startsWith("finance."),
    )) {
      await connection.execute(
        "INSERT INTO system_settings (setting_key,value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_key=VALUES(setting_key)",
        [setting.key, JSON.stringify(setting.default)],
      );
    }
    console.log(
      `Phase 14 seed complete; responsibility scheme ${seeded ? "v1 created" : "unchanged"}. Quote catalog, grants and missing setting defaults are ensured without overwriting existing rows.`,
    );
  } finally {
    connection.release();
  }
} finally {
  await pool.end();
}

void env;
