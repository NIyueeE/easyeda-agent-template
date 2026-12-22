import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { findWindowsTemp } from "./lib/client-stage.js";
import { publishProject } from "./lib/project-publish.js";
import { createProjectLock } from "./project-lock.js";

const root = resolve(import.meta.dir, "..");
const designPath = join(root, "design.json");
const design = JSON.parse(readFileSync(designPath, "utf8"));
const projectName = design.name;
const finalProjectDir = join(root, "hardware", projectName);
const buildReport = join(root, "build", "build-report.json");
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

const windowsTemp = findWindowsTemp();
const runRoot = windowsTemp
  ? join(
      windowsTemp,
      "easyeda-cli-work",
      `run-${process.pid}-${Date.now()}`,
    )
  : join(root, "build", ".work", `run-${process.pid}-${Date.now()}`);
const targetDir = join(runRoot, projectName);

let exitCode = 0;
try {
  mkdirSync(dirname(buildReport), { recursive: true });
  mkdirSync(dirname(targetDir), { recursive: true });

  const buildStatus = runBun([
    officialBuild,
    "--design",
    designPath,
    "--dir",
    targetDir,
    "--force",
    "--report",
    buildReport,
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

  if (exitCode === 0 && mode === "build") {
    const publishWorkDir = join(
      root,
      "build",
      ".publish",
      `${projectName}-${process.pid}-${Date.now()}`,
    );
    const lock = createProjectLock(designPath, targetDir);
    publishProject(targetDir, finalProjectDir, publishWorkDir, lock);
    console.log(`Published generated project and lock for ${projectName}`);
  }

  if (exitCode === 0 && mode === "verify") {
    console.log("Clean client build verification passed.");
  }
} finally {
  rmSync(runRoot, { recursive: true, force: true });
}

if (exitCode !== 0) process.exit(exitCode);
