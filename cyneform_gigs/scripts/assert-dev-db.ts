const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) throw new Error("DATABASE_URL is required; refusing database operation.");
if (process.env.NODE_ENV?.toLowerCase() === "production") {
  throw new Error("NODE_ENV=production; refusing development database operation.");
}

let url: URL;
try {
  url = new URL(rawUrl);
} catch {
  throw new Error("DATABASE_URL is invalid; refusing database operation.");
}
const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
if (url.protocol !== "mysql:" && url.protocol !== "mariadb:") {
  throw new Error("DATABASE_URL must use the mysql or mariadb protocol.");
}
const allowedHosts = new Set(["localhost", "127.0.0.1", "::1", "mariadb"]);
if (!allowedHosts.has(host)) {
  throw new Error(`Database host '${host}' is not an approved local development host.`);
}
const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
if (!database || database.toLowerCase().includes("prod")) {
  throw new Error("Database name is missing or contains 'prod'; refusing database operation.");
}
if (process.env.DB_NAME && process.env.DB_NAME !== database) {
  throw new Error("DB_NAME does not match DATABASE_URL; refusing database operation.");
}
const configuredHost = process.env.DB_HOST?.toLowerCase();
if (configuredHost && !allowedHosts.has(configuredHost)) {
  throw new Error(`DB_HOST '${configuredHost}' is not an approved local development host.`);
}
if (
  configuredHost &&
  configuredHost !== host &&
  !(configuredHost === "localhost" && host === "127.0.0.1")
) {
  throw new Error("DB_HOST does not match DATABASE_URL; refusing database operation.");
}

console.log(`Development database guard passed (${host}/${database}).`);
