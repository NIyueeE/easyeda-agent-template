import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const argv = process.argv.slice(2);

function option(name) {
  const index = argv.indexOf(name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : null;
}

const designFile = resolve(root, option("--design") ?? "design.json");
const design = JSON.parse(readFileSync(designFile, "utf8"));
const projectName = String(design.name ?? "").trim();
if (!projectName) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

const projectDir = resolve(
  root,
  option("--dir") ?? join("hardware", projectName),
);
const out = resolve(root, option("--out") ?? join("build", "project-report.md"));
const officialReport = join(
  root,
  "vendor",
  "easyeda-eprj3-skill",
  "scripts",
  "report.js",
);

function newestReport() {
  const explicit = option("--report");
  if (explicit) return resolve(root, explicit);
  const candidates = [
    join(root, "build", "build-report.json"),
    join(root, "build", "verify-report.json"),
  ].filter((path) => existsSync(path));
  if (!candidates.length) return null;
  candidates.sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs);
  return candidates[0];
}

const args = [
  officialReport,
  "--dir",
  projectDir,
  "--design",
  designFile,
  "--out",
  out,
];
const buildReport = newestReport();
if (buildReport) args.push("--report", buildReport);

const result = spawnSync(process.execPath, args, {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
