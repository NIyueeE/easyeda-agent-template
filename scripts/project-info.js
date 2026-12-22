import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const design = JSON.parse(readFileSync(resolve(root, "design.json"), "utf8"));
const name = String(design.name ?? "").trim();

if (!name) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

const command = process.argv[2] ?? "name";
if (command === "name") {
  console.log(name);
} else if (command === "dir") {
  console.log(resolve(root, "hardware", name));
} else if (command === "json") {
  console.log(JSON.stringify({ name, dir: resolve(root, "hardware", name) }));
} else {
  console.error(`Unknown project-info command: ${command}`);
  process.exit(1);
}
