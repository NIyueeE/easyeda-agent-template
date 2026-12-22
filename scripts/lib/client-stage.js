import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

export function findWindowsTemp() {
  const usersRoot = "/mnt/c/Users";
  if (!existsSync(usersRoot)) {
    return null;
  }

  const preferred = join(
    usersRoot,
    "Administrator",
    "AppData",
    "Local",
    "Temp",
  );
  if (existsSync(preferred)) {
    return preferred;
  }

  const ignored = new Set([
    "All Users",
    "Default",
    "Default User",
    "Public",
    "desktop.ini",
  ]);
  for (const name of readdirSync(usersRoot)) {
    if (ignored.has(name)) {
      continue;
    }
    const candidate = join(usersRoot, name, "AppData", "Local", "Temp");
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

export function clientStageProjectDir(root, projectName) {
  if (process.env.EASYEDA_CLIENT_PROJECT_DIR) {
    return resolve(process.env.EASYEDA_CLIENT_PROJECT_DIR);
  }

  const windowsTemp = findWindowsTemp();
  const base = windowsTemp
    ? join(windowsTemp, "easyeda-agent-projects")
    : join(root, "build", "client-stage");
  return join(base, projectName);
}
