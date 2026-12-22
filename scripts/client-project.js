#!/usr/bin/env bun

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import {
  assertWindowsDrivePath,
  clientStageProjectDir,
} from "./lib/client-stage.js";

const root = resolve(import.meta.dir, "..");
const design = JSON.parse(readFileSync(join(root, "design.json"), "utf8"));
const projectName = String(design.name ?? "").trim();

if (!projectName) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

const target = clientStageProjectDir(root, projectName);
if (process.argv.includes("--print")) {
  console.log(target);
  process.exit(0);
}

assertWindowsDrivePath(root, "repository");
assertWindowsDrivePath(target, "client staging directory");

const source = join(root, "hardware", projectName);

if (!existsSync(source)) {
  console.error(`Generated project not found: ${source}`);
  process.exit(1);
}
if (
  source === target ||
  target === root ||
  root.startsWith(`${target}${sep}`) ||
  basename(target) !== projectName
) {
  console.error(`Unsafe client staging directory: ${target}`);
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true });

console.log(`Staged EasyEDA client project: ${target}`);
