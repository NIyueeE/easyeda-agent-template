import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { findWindowsTemp } from "./lib/client-stage.js";

const root = resolve(import.meta.dir, "..");
const designPath = join(root, "design.json");
const design = JSON.parse(readFileSync(designPath, "utf8"));
const projectName = design.name;
const finalProjectDir = join(root, "hardware", projectName);
const buildReport = join(root, "build", "build-report.json");
const verifyReport = join(root, "build", "verify-report.json");
const officialBuild = join(
  root,
  "vendor",
  "easyeda-eprj3-skill",
  "scripts",
  "build.js",
);
const officialPadcheck = join(
  root,
  "vendor",
  "easyeda-eprj3-skill",
  "scripts",
  "padcheck.js",
);
const cliWrapper = join(root, "scripts", "easyeda-cli.js");
const realCli =
  process.env.LCEDA_PRO_REAL_CLI ??
  process.env.EASYEDA_PRO_REAL_CLI ??
  "/mnt/c/Program Files/easyeda-pro/easyeda-pro.exe";
const mode = process.argv.includes("--verify") ? "verify" : "build";

function runBun(args, extraEnv = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: {
      ...process.env,
      LCEDA_PRO_CLI: cliWrapper,
      LCEDA_PRO_REAL_CLI: realCli,
      EASYEDA_PRO_CLI: cliWrapper,
      ...extraEnv,
    },
    stdio: "inherit",
  });

  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}

function normalizeFileModes(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) normalizeFileModes(path);
    else if (entry.isFile()) chmodSync(path, 0o644);
  }
}

const windowsTemp = findWindowsTemp();
const runRoot = windowsTemp
  ? join(
      windowsTemp,
      "easyeda-cli-work",
      `run-${process.pid}-${Date.now()}`,
    )
  : join(root, "build", ".work", `run-${process.pid}-${Date.now()}`);
const targetDir =
  windowsTemp || mode === "verify"
    ? join(runRoot, projectName)
    : finalProjectDir;
const reportPath = mode === "verify" ? verifyReport : buildReport;

let exitCode = 0;
try {
  mkdirSync(root, { recursive: true });
  mkdirSync(dirname(reportPath), { recursive: true });
  mkdirSync(dirname(targetDir), { recursive: true });

  const buildStatus = runBun([
    officialBuild,
    "--design",
    designPath,
    "--dir",
    targetDir,
    "--force",
    "--report",
    reportPath,
  ]);
  if (buildStatus !== 0) {
    exitCode = buildStatus;
  }

  if (exitCode === 0) {
    const padcheckStatus = runBun([
      officialPadcheck,
      "--dir",
      targetDir,
      "--json",
      "--strict",
    ]);
    if (padcheckStatus !== 0) exitCode = padcheckStatus;
  }

  if (exitCode === 0 && mode === "build" && windowsTemp) {
    rmSync(finalProjectDir, { recursive: true, force: true });
    mkdirSync(dirname(finalProjectDir), { recursive: true });
    cpSync(targetDir, finalProjectDir, { recursive: true });
    normalizeFileModes(finalProjectDir);
    console.log(`Copied generated project to ${finalProjectDir}`);
  }

  if (exitCode === 0 && mode === "verify") {
    console.log("Clean client build verification passed.");
  }
} finally {
  rmSync(runRoot, { recursive: true, force: true });
}

if (exitCode !== 0) process.exit(exitCode);
