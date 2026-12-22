import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  assertWindowsDrivePath,
  windowsWorkDir,
} from "./client-stage.js";
import { patchGeneratedProjectMetadata } from "./project-metadata.js";

const require = createRequire(import.meta.url);

export function realClientPath() {
  return (
    process.env.LCEDA_PRO_REAL_CLI ??
    process.env.EASYEDA_PRO_REAL_CLI ??
    "/mnt/c/Program Files/easyeda-pro/easyeda-pro.exe"
  );
}

export function runProjectCommand(
  root,
  args,
  extraEnv = {},
  stdio = "inherit",
) {
  const cliWrapper = join(root, "scripts", "easyeda-cli.js");
  const customLibraryDir =
    extraEnv.EASYEDA_CUSTOM_LIBRARY_DIR ??
    process.env.EASYEDA_CUSTOM_LIBRARY_DIR;
  const finalArgs = customLibraryDir
    ? [
        "--preload",
        join(root, "scripts", "lib", "easyeda-library-preload.js"),
        ...args,
      ]
    : args;
  const result = spawnSync(process.execPath, finalArgs, {
    cwd: root,
    env: {
      ...process.env,
      LCEDA_PRO_CLI: cliWrapper,
      LCEDA_PRO_REAL_CLI: realClientPath(),
      EASYEDA_PRO_CLI: cliWrapper,
      ...extraEnv,
    },
    stdio,
  });

  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}

function stageCustomLibraries(designFile, rootDir) {
  if (!existsSync(designFile)) {
    return null;
  }
  const text = readFileSync(designFile, "utf8").replace(/^\uFEFF/u, "");
  const design = JSON.parse(text);
  const libraries = design.libraries;
  if (
    !libraries ||
    typeof libraries !== "object" ||
    Array.isArray(libraries) ||
    Object.keys(libraries).length === 0
  ) {
    return null;
  }

  const libraryDir = join(rootDir, "custom-libraries");
  for (const [name, entry] of Object.entries(libraries)) {
    const documentField =
      entry?.kind === "footprint"
        ? "footprintDoc"
        : entry?.kind === "symbol"
          ? "symbolDoc"
          : null;
    if (
      !/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(name) ||
      !documentField ||
      !Array.isArray(entry[documentField]) ||
      !entry[documentField].every((line) => typeof line === "string")
    ) {
      throw new Error(`invalid embedded library entry: ${name}`);
    }
    const folder = entry.kind === "footprint" ? "footprint" : "symbol";
    const directory = join(libraryDir, folder);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, `${name}.json`),
      `${JSON.stringify(Object.assign({}, entry, { name }), null, 2)}\n`,
      "utf8",
    );
  }
  return libraryDir;
}

function readDesign(designFile) {
  const text = readFileSync(designFile, "utf8").replace(/^\uFEFF/u, "");
  return JSON.parse(text);
}

function runClientImport({ root, design, projectDir }) {
  if (
    !Array.isArray(design.parts) ||
    design.parts.length === 0 ||
    design.parts.some((part) => part.ic)
  ) {
    return;
  }
  const CLI_LIB = require("../../vendor/easyeda-eprj3-skill/scripts/lib/cli-lib.js");
  const seen = new Set();
  const pcbPlan = [];
  for (const part of design.parts) {
    const designator = String(part.multiUnitBase || part.id);
    if (seen.has(designator)) {
      continue;
    }
    seen.add(designator);
    const pose =
      design.pcb?.place?.[designator] ?? design.pcb?.place?.[part.id];
    if (!Array.isArray(pose) || pose.length < 3) {
      throw new Error(`missing PCB placement for ${designator}`);
    }
    pcbPlan.push({
      designator,
      x: Number(pose[0]),
      y: Number(pose[1]),
      rotation: Number(pose[2]) || 0,
    });
  }

  const previousCli = process.env.LCEDA_PRO_CLI;
  const previousReal = process.env.LCEDA_PRO_REAL_CLI;
  process.env.LCEDA_PRO_CLI = join(root, "scripts", "easyeda-cli.js");
  process.env.LCEDA_PRO_REAL_CLI = realClientPath();
  try {
    const result = CLI_LIB.placeInstances(projectDir, {
      sch: [],
      flagPlan: [],
      wirePlan: [],
      pcbPlan,
      attrPlan: [],
      ncPlan: [],
      schematicName:
        design.sheet?.schematic ?? design.schematic ?? "Schematic1",
    });
    if (!result?.imported || result.importError) {
      throw new Error(
        `client schematic-to-PCB import failed: ${
          result?.importError ?? "importChanges returned false"
        }`,
      );
    }
    if (result.importEmpty) {
      throw new Error(
        `client schematic-to-PCB import failed: ${result.importEmpty}`,
      );
    }
    if (Array.isArray(result.missing) && result.missing.length > 0) {
      throw new Error(
        `client import did not create: ${result.missing.join(", ")}`,
      );
    }
    if (Number(result.moved) !== pcbPlan.length) {
      throw new Error(
        `client import moved ${result.moved ?? 0}/${pcbPlan.length} footprints`,
      );
    }
  } finally {
    if (previousCli === undefined) {
      delete process.env.LCEDA_PRO_CLI;
    } else {
      process.env.LCEDA_PRO_CLI = previousCli;
    }
    if (previousReal === undefined) {
      delete process.env.LCEDA_PRO_REAL_CLI;
    } else {
      process.env.LCEDA_PRO_REAL_CLI = previousReal;
    }
  }
}

export function buildProjectToTemp({
  root,
  designFile,
  projectName,
  reportFile,
  strict = false,
  prefix = "easyeda-cli-work",
  quiet = false,
  clientImport = true,
}) {
  if (clientImport) {
    assertWindowsDrivePath(root, "repository");
  }
  const scripts = join(root, "vendor", "easyeda-eprj3-skill", "scripts");
  const runRoot = join(
    windowsWorkDir(root),
    prefix,
    `run-${process.pid}-${Date.now()}`,
  );
  const targetDir = join(runRoot, projectName);

  mkdirSync(dirname(reportFile), { recursive: true });
  mkdirSync(dirname(targetDir), { recursive: true });
  const libraryDir = stageCustomLibraries(designFile, runRoot);
  const tempDir = join(runRoot, "tmp");
  mkdirSync(tempDir, { recursive: true });
  const buildEnv = {
    TMPDIR: tempDir,
    TEMP: tempDir,
    TMP: tempDir,
    ...(libraryDir ? { EASYEDA_CUSTOM_LIBRARY_DIR: libraryDir } : {}),
  };

  let exitCode = 0;
  const run = (name, args, extraEnv = {}) => {
    if (exitCode !== 0) {
      return false;
    }
    exitCode = runProjectCommand(
      root,
      [join(scripts, name), ...args],
      extraEnv,
      quiet ? "ignore" : "inherit",
    );
    return exitCode === 0;
  };

  if (
    run(
      "build.js",
      [
        "--design",
        designFile,
        "--dir",
        targetDir,
        "--force",
        "--report",
        reportFile,
      ],
      buildEnv,
    )
  ) {
    patchGeneratedProjectMetadata({
      designFile,
      projectDir: targetDir,
    });
    if (clientImport) {
      try {
        runClientImport({
          root,
          design: readDesign(designFile),
          projectDir: targetDir,
        });
      } catch (error) {
        console.error(error.message);
        exitCode = 1;
      }
    }
    if (
      run("padcheck.js", ["--dir", targetDir, "--json", "--strict"]) &&
      strict &&
      run("lint-layout.js", [
        "--dir",
        targetDir,
        "--json",
        "--strict",
        "--min-score",
        "90",
      ])
    ) {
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

export function runDesignCommand({ root, designFile, projectName, args }) {
  assertWindowsDrivePath(root, "repository");
  const scripts = join(root, "vendor", "easyeda-eprj3-skill", "scripts");
  const workDir = windowsWorkDir(root);
  mkdirSync(workDir, { recursive: true });
  const libraryRoot = mkdtempSync(join(workDir, "design-"));
  try {
    const libraryDir = stageCustomLibraries(resolve(designFile), libraryRoot);
    const tempDir = join(libraryRoot, "tmp");
    mkdirSync(tempDir, { recursive: true });
    const env = {
      TMPDIR: tempDir,
      TEMP: tempDir,
      TMP: tempDir,
      ...(libraryDir ? { EASYEDA_CUSTOM_LIBRARY_DIR: libraryDir } : {}),
    };
    return runProjectCommand(
      root,
      [
        join(scripts, "build.js"),
        "--design",
        resolve(designFile),
        "--dir",
        join(root, "hardware", projectName),
        ...args,
      ],
      env,
    );
  } finally {
    rmSync(libraryRoot, { recursive: true, force: true });
  }
}
