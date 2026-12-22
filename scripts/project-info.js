import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const design = JSON.parse(readFileSync(join(root, "design.json"), "utf8"));
const name = String(design.name ?? "").trim();

if (!name) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

console.log(name);
