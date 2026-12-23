#!/usr/bin/env bun

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertWindowsDrivePath,
  windowsWorkDir,
} from "./lib/client-stage.js";

const root = resolve(import.meta.dir, "..");
const failures = [];

function readText(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

const bunVersion = String(process.versions.bun ?? "");
if (bunVersion) {
  const [major = 0, minor = 0] = bunVersion.split(".").map(Number);
  if (major < 1 || (major === 1 && minor < 5)) {
    failures.push(
      `Bun 1.5+ is required; found ${bunVersion}. Install Bun 1.5+ in WSL or set BUN to a supported executable.`,
    );
  }
} else {
  failures.push("Run project commands through Bun 1.5+ in WSL.");
}

const systemText = [
  process.env.WSL_DISTRO_NAME ?? "",
  readText("/proc/version"),
  readText("/proc/sys/kernel/osrelease"),
].join("\n");
if (!/microsoft/iu.test(systemText)) {
  failures.push(
    "EasyEDA client work must run from WSL. Run the command inside the WSL shell.",
  );
}

try {
  assertWindowsDrivePath(root, "repository");
} catch (error) {
  failures.push(error.message);
}

const realCli =
  process.env.LCEDA_PRO_REAL_CLI ??
  process.env.EASYEDA_PRO_REAL_CLI ??
  "/mnt/c/Program Files/easyeda-pro/easyeda-pro.exe";
if (!existsSync(realCli)) {
  failures.push(
    `EasyEDA Pro executable not found at ${realCli}. Install EasyEDA Pro in Windows ` +
      "and set LCEDA_PRO_CLI to its /mnt/<drive>/ path when needed.",
  );
}

if (failures.length > 0) {
  console.error("EasyEDA client host check failed:");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

// Keep host diagnostics off stdout so JSON-producing recipes stay parseable.
console.error(
  `Host check passed: WSL, Windows-drive workspace ${root}, ` +
    `Bun ${bunVersion}, EasyEDA Pro ${realCli}.`,
);
console.error(`Client scratch directory: ${windowsWorkDir(root)}`);
console.error(
  "EasyEDA Pro must be running with its local CLI bridge; agent sessions use its MCP server.",
);
