#!/usr/bin/env bun

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const realCli =
  process.env.LCEDA_PRO_REAL_CLI ??
  "/mnt/c/Program Files/easyeda-pro/easyeda-pro.exe";

if (!existsSync(realCli)) {
  console.error(`EasyEDA Pro executable not found: ${realCli}`);
  process.exit(1);
}

function toWindowsPath(input) {
  if (input === "-") {
    return input;
  }

  if (/^[a-zA-Z]:[\\/]/u.test(input)) {
    return input;
  }

  const absolute = resolve(input);
  const mountMatch = absolute.match(/^\/mnt\/([a-zA-Z])\/(.*)$/u);
  if (mountMatch) {
    return `${mountMatch[1].toUpperCase()}:\\${mountMatch[2].replaceAll("/", "\\")}`;
  }

  throw new Error(
    `EasyEDA client paths must be on a Windows drive (got ${absolute}). ` +
      "Keep the repository under /mnt/<drive>/ and pass Windows paths or /mnt/<drive>/ paths.",
  );
}

const args = process.argv.slice(2);
try {
  for (let index = 0; index < args.length - 1; index += 1) {
    if (args[index] === "--path" || args[index] === "--code-file") {
      args[index + 1] = toWindowsPath(args[index + 1]);
      index += 1;
    }
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const result = spawnSync(realCli, args, {
  stdio: "inherit",
  windowsHide: true,
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
