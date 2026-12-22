import { join, resolve } from "node:path";

const WINDOWS_DRIVE_PATH = /^\/mnt\/[a-z]\//iu;

export function isWindowsDrivePath(value) {
  return WINDOWS_DRIVE_PATH.test(`${resolve(value)}/`);
}

export function assertWindowsDrivePath(value, label = "workspace") {
  const absolute = resolve(value);
  if (!isWindowsDrivePath(absolute)) {
    throw new Error(
      `EasyEDA client work requires the ${label} on a Windows drive, ` +
        `for example C:\\work\\easyeda-agent-template accessed as ` +
        `/mnt/c/work/easyeda-agent-template (got ${absolute}).`,
    );
  }
  return absolute;
}

export function windowsWorkDir(root) {
  return join(resolve(root), "build", ".work");
}

export function clientStageProjectDir(root, projectName) {
  return join(windowsWorkDir(root), "client-stage", projectName);
}
