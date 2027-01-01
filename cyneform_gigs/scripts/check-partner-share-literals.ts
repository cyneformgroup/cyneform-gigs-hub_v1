import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dir, "..");
const violations: string[] = [];

async function scan(directory: string): Promise<void> {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== "dist") await scan(file);
      continue;
    }
    if (!/\.(?:ts|tsx|js|jsx)$/.test(entry.name) || /\.(?:test|spec)\.[^.]+$/.test(entry.name))
      continue;
    if (file.includes(`${path.sep}seed`)) continue;
    const source = await readFile(file, "utf8");
    if (/(?:^|\D)(?:51\.1|48\.9)(?!\d)/.test(source)) violations.push(path.relative(root, file));
  }
}

await Promise.all([scan(path.join(root, "apps")), scan(path.join(root, "packages"))]);
if (violations.length) {
  console.error(`Hard-coded rounded partner shares found:\n${violations.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("No hard-coded rounded partner shares found in application or package source.");
}
