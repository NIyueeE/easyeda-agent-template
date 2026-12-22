import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

function normalizeFileModes(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      normalizeFileModes(path);
    } else if (entry.isFile()) {
      chmodSync(path, 0o644);
    }
  }
}

export function publishProject(source, destination, workDir, lock) {
  const projectName = basename(destination);
  const pending = join(workDir, projectName);
  const pendingLock = join(workDir, `${projectName}.lock.json`);
  const backup = join(workDir, `${projectName}.previous`);
  const backupLock = join(workDir, `${projectName}.lock.previous`);
  const lockDestination = `${destination}.lock.json`;

  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, pending, { recursive: true });
  normalizeFileModes(pending);
  writeFileSync(pendingLock, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
  chmodSync(pendingLock, 0o644);

  let projectBackedUp = false;
  let lockBackedUp = false;
  let projectPublished = false;
  let lockPublished = false;
  let cleanWorkDir = true;

  try {
    if (existsSync(destination)) {
      renameSync(destination, backup);
      projectBackedUp = true;
    }
    if (existsSync(lockDestination)) {
      renameSync(lockDestination, backupLock);
      lockBackedUp = true;
    }
    renameSync(pending, destination);
    projectPublished = true;
    renameSync(pendingLock, lockDestination);
    lockPublished = true;
  } catch (error) {
    const rollbackErrors = [];

    if (lockPublished) {
      try {
        rmSync(lockDestination, { force: true });
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError.message);
      }
    }
    if (projectPublished) {
      try {
        rmSync(destination, { recursive: true, force: true });
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError.message);
      }
    }
    if (projectBackedUp && !existsSync(destination) && existsSync(backup)) {
      try {
        renameSync(backup, destination);
        projectBackedUp = false;
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError.message);
      }
    }
    if (
      lockBackedUp &&
      !existsSync(lockDestination) &&
      existsSync(backupLock)
    ) {
      try {
        renameSync(backupLock, lockDestination);
        lockBackedUp = false;
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError.message);
      }
    }

    if (rollbackErrors.length > 0) {
      cleanWorkDir = false;
      throw new Error(
        `Failed to publish ${destination} and restore every previous file. ` +
          `Recovery files remain under ${workDir}. ` +
          `Rollback errors: ${rollbackErrors.join("; ")}`,
        { cause: error },
      );
    }
    throw error;
  } finally {
    if (cleanWorkDir) {
      rmSync(workDir, { recursive: true, force: true });
    }
  }
}
