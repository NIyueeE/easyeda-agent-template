import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { clientStageProjectDir } from "./lib/client-stage.js";

const root = resolve(import.meta.dir, "..");
const design = JSON.parse(readFileSync(join(root, "design.json"), "utf8"));
const projectName = String(design.name ?? "").trim();

if (!projectName) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

console.log(clientStageProjectDir(root, projectName));
