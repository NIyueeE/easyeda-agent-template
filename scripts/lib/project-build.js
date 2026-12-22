import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { findWindowsTemp } from "./client-stage.js";

export function realClientPath() {
  return (
    process.env.LCEDA_PRO_REAL_CLI
    ?? process.env.EASYEDA_PRO_REAL_CLI
    ?? "/mnt/c/Program Files/easyeda-pro/easyeda-pro.exe"
  );
}

export function runProjectCommand(root, args, extraEnv = {}) {
  const cliWrapper = join(root, "scripts", "easyeda-cli.js");
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: {
      ...process.env,
      LCEDA_PRO_CLI: cliWrapper,
      LCEDA_PRO_REAL_CLI: realClientPath(),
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

export function buildProjectToTemp({
  root,
  designFile,
  projectName,
  reportFile,
  strict = false,
  prefix = "easyeda-cli-work",
}) {
  const scripts = join(
    root,
    "vendor",
    "easyeda-eprj3-skill",
    "scripts",
  );
  const windowsTemp = findWindowsTemp();
  const runRoot = windowsTemp
    ? join(
        windowsTemp,
        prefix,
        `run-${process.pid}-${Date.now()}`,
      )
    : join(root, "build", ".work", `run-${process.pid}-${Date.now()}`);
  const targetDir = join(runRoot, projectName);

  mkdirSync(dirname(reportFile), { recursive: true });
  mkdirSync(dirname(targetDir), { recursive: true });

  let exitCode = 0;
  const run = (name, args) => {
    if (exitCode !== 0) return false;
    exitCode = runProjectCommand(root, [join(scripts, name), ...args]);
    return exitCode === 0;
  };

  if (
    run("build.js", [
      "--design",
      designFile,
      "--dir",
      targetDir,
      "--force",
      "--report",
      reportFile,
    ])
    && run("padcheck.js", ["--dir", targetDir, "--json", "--strict"])
    && strict
  ) {
    if (run("lint-layout.js", [
      "--dir",
      targetDir,
      "--json",
      "--strict",
      "--min-score",
      "90",
    ])) {
      run("drc.js", [
        "--dir",
        targetDir,
        "--design",
        designFile,
        "--json",
        "--min-score",
        "90",
      ]);
    }
  }

  return {
    runRoot,
    targetDir,
    reportFile,
    exitCode,
    cleanup() {
      rmSync(runRoot, { recursive: true, force: true });
    },
  };
}
