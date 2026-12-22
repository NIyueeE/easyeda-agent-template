#!/usr/bin/env bun

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";

const LOCK_SCHEMA = "easyeda-agent-project-lock/1";

function sha256(data) {
  return `sha256:${createHash("sha256").update(data).digest("hex")}`;
}

function readDesignName(designFile) {
  const design = JSON.parse(readFileSync(designFile, "utf8"));
  const name = String(design.name ?? "").trim();
  if (!name) {
    throw new Error("design.json must define a non-empty name");
  }
  if (
    design.board
    && design.meta?.layers !== undefined
    && Number(design.meta.layers) !== Number(design.board.layers)
  ) {
    throw new Error(
      `meta.layers "${design.meta.layers}" does not match `
      + `board.layers "${design.board.layers}"`,
    );
  }
  return name;
}

function collectFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "Thumbs.db") continue;
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`symbolic links are not supported in the generated project: ${path}`);
    }
    if (entry.isDirectory()) {
      files.push(...collectFiles(path));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

function digestProject(projectDir) {
  if (!existsSync(projectDir)) {
    throw new Error(`generated project not found: ${projectDir}`);
  }

  const records = collectFiles(projectDir)
    .map((path) => ({
      path,
      relativePath: relative(projectDir, path).split(sep).join("/"),
    }))
    .sort((left, right) => (
      left.relativePath < right.relativePath
        ? -1
        : left.relativePath > right.relativePath
          ? 1
          : 0
    ))
    .map(({ path, relativePath }) => {
      const data = readFileSync(path);
      return {
        path: relativePath,
        bytes: data.length,
        sha256: sha256(data),
      };
    });

  return {
    digest: sha256(Buffer.from(JSON.stringify(records))),
    files: records.length,
  };
}

export function createProjectLock(designFile, projectDir) {
  const name = readDesignName(designFile);
  if (basename(projectDir) !== name) {
    throw new Error(`project directory must end with ${name}: ${projectDir}`);
  }
  return {
    schema: LOCK_SCHEMA,
    design: sha256(readFileSync(designFile)),
    project: digestProject(projectDir),
  };
}

function lockPathFor(root, projectName) {
  return join(root, "hardware", `${projectName}.lock.json`);
}

export function verifyProjectLock(root, designFile) {
  const name = readDesignName(designFile);
  const projectDir = join(root, "hardware", name);
  const lockFile = lockPathFor(root, name);
  const issues = [];

  if (!existsSync(projectDir)) {
    return {
      ok: false,
      name,
      projectDir,
      lockFile,
      files: 0,
      issues: [`generated project not found: ${projectDir}`],
    };
  }

  const designDigest = sha256(readFileSync(designFile));
  const project = digestProject(projectDir);

  if (!existsSync(lockFile)) {
    issues.push(`lock file not found: ${lockFile}`);
  } else {
    let lock = null;
    try {
      lock = JSON.parse(readFileSync(lockFile, "utf8"));
    } catch (error) {
      issues.push(`unable to read ${lockFile}: ${error.message}`);
    }

    if (lock) {
      if (lock.schema !== LOCK_SCHEMA) {
        issues.push(`unexpected lock schema "${lock.schema ?? ""}"`);
      }
      if (lock.design !== designDigest) {
        issues.push("design.json changed since the last build");
      }
      if (
        lock.project?.digest !== project.digest
        || Number(lock.project?.files) !== project.files
      ) {
        issues.push("generated project files changed since the last build");
      }
    }
  }

  return {
    ok: issues.length === 0,
    name,
    projectDir,
    lockFile,
    files: project.files,
    issues,
  };
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  const designFile = join(root, "design.json");

  try {
    const result = verifyProjectLock(root, designFile);
    if (!result.ok) {
      console.error(`Design sync check failed for hardware/${result.name}:`);
      for (const issue of result.issues) console.error(`  - ${issue}`);
      console.error("Run `just build` to regenerate the project and its lock.");
      process.exit(1);
    }
    console.log(
      `Design sync check passed: design.json matches hardware/${result.name} `
      + `(${result.files} files).`,
    );
  } catch (error) {
    console.error(`Design sync check failed: ${error.message}`);
    process.exit(1);
  }
}
