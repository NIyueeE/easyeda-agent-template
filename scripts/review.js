#!/usr/bin/env bun

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { verifyProjectLock } from "./project-lock.js";

const root = resolve(import.meta.dir, "..");
const designFile = join(root, "design.json");
const buildDir = join(root, "build");
const reportPath = join(buildDir, "project-report.md");
const auditPath = join(buildDir, "netlist-audit.json");
const buildReportPath = join(buildDir, "build-report.json");
const officialReport = join(
  root,
  "vendor",
  "easyeda-eprj3-skill",
  "scripts",
  "report.js",
);
const officialNetlist = join(
  root,
  "vendor",
  "easyeda-eprj3-skill",
  "scripts",
  "netlist.js",
);

function run(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const sync = verifyProjectLock(root, designFile);
if (!sync.ok) {
  console.error(
    `Review blocked: hardware/${sync.name} is out of sync with design.json.`,
  );
  for (const issue of sync.issues) {
    console.error(`  - ${issue}`);
  }
  process.exit(1);
}
const { projectDir } = sync;

mkdirSync(buildDir, { recursive: true });

const reportArgs = [
  officialReport,
  "--dir",
  projectDir,
  "--design",
  designFile,
  "--out",
  reportPath,
];
if (existsSync(buildReportPath)) {
  reportArgs.push("--report", buildReportPath);
}
run(reportArgs);
run([
  officialNetlist,
  "--dir",
  projectDir,
  "--design",
  designFile,
  "--audit",
  auditPath,
]);

let audit;
try {
  audit = JSON.parse(readFileSync(auditPath, "utf8"));
} catch (error) {
  console.error(`Unable to read netlist audit ${auditPath}: ${error.message}`);
  process.exit(1);
}

if (audit.mechanical?.ok !== true) {
  console.error(`Netlist audit gate failed. See ${auditPath}.`);
  process.exit(1);
}

console.log(`Review artifacts are in ${buildDir}.`);
