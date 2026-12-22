import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { clientStageProjectDir } from "./lib/client-stage.js";

const root = resolve(import.meta.dir, "..");
const design = JSON.parse(readFileSync(join(root, "design.json"), "utf8"));
const projectName = String(design.name ?? "").trim();
if (!projectName) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

const source = process.env.EASYEDA_SOURCE_PROJECT
  ? resolve(process.env.EASYEDA_SOURCE_PROJECT)
  : join(root, "hardware", projectName);
const target = clientStageProjectDir(root, projectName);

if (!existsSync(source)) {
  console.error(`Generated project not found: ${source}`);
  process.exit(1);
}

if (source === target) {
  console.error("Source and client staging directories must be different.");
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true });

console.log(`Staged EasyEDA client project: ${target}`);
