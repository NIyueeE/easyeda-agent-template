import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

export function normalizeFileModes(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) normalizeFileModes(path);
    else if (entry.isFile()) chmodSync(path, 0o644);
  }
}

export function publishProject(source, destination, workDir) {
  const projectName = basename(destination);
  const pending = join(workDir, projectName);
  const backup = join(workDir, `${projectName}.previous`);

  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  cpSync(source, pending, { recursive: true });
  normalizeFileModes(pending);

  let backedUp = false;
  let published = false;
  try {
    if (existsSync(destination)) {
      renameSync(destination, backup);
      backedUp = true;
    }
    mkdirSync(dirname(destination), { recursive: true });
    renameSync(pending, destination);
    published = true;
  } catch (error) {
    if (backedUp && !existsSync(destination) && existsSync(backup)) {
      try {
        renameSync(backup, destination);
      } catch (restoreError) {
        throw new Error(
          `Failed to publish ${destination} and restore the previous copy. `
          + `The backup remains at ${backup}. Restore error: ${restoreError.message}`,
          { cause: error },
        );
      }
    }
    throw error;
  } finally {
    if (published || !existsSync(backup)) {
      rmSync(workDir, { recursive: true, force: true });
    }
  }
}
