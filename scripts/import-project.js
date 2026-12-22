#!/usr/bin/env bun

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  analyzeProject,
  compareDesignDocuments,
  compareProjectModels,
  normalizeProjectDir,
  renderImportReport,
  renderParityReport,
  safeName,
  summarizeIssues,
} from "./lib/project-model.js";
import { buildProjectToTemp } from "./lib/project-build.js";
import { publishProject } from "./lib/project-publish.js";
import { createProjectLock } from "./project-lock.js";

const root = resolve(import.meta.dir, "..");
const command = process.argv[2];
const input = process.argv[3];
const commands = new Set(["inspect", "extract", "verify", "adopt"]);
const SAFE_PROJECT_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

function printIssueGroups(issues, log = console.log, exampleLimit = 2) {
  for (const group of summarizeIssues(issues, exampleLimit)) {
    log(`- ${group.code} (${group.count}): ${group.examples[0] ?? ""}`);
    for (const example of group.examples.slice(1)) {
      log(`  ${example}`);
    }
    if (group.omitted > 0) {
      log(`  ${group.omitted} more instance(s) in the report`);
    }
  }
}

function previousProjectName(designBytes) {
  if (!designBytes) {
    return null;
  }
  try {
    const design = JSON.parse(designBytes.toString("utf8"));
    const name = String(design.name ?? "").trim();
    return SAFE_PROJECT_NAME.test(name) ? name : null;
  } catch {
    return null;
  }
}

function backupCurrentState({
  workspaceRoot,
  backupDir,
  projectNames,
  designFile,
}) {
  rmSync(backupDir, { recursive: true, force: true });
  mkdirSync(backupDir, { recursive: true });

  if (existsSync(designFile)) {
    cpSync(designFile, join(backupDir, "design.json"));
  }
  for (const name of new Set(projectNames.filter(Boolean))) {
    const projectDir = join(workspaceRoot, "hardware", name);
    const lockFile = `${projectDir}.lock.json`;
    if (existsSync(projectDir)) {
      const projectBackup = join(backupDir, "hardware", name);
      mkdirSync(dirname(projectBackup), { recursive: true });
      cpSync(projectDir, projectBackup, { recursive: true });
    }
    if (existsSync(lockFile)) {
      const lockBackup = join(backupDir, "hardware", `${name}.lock.json`);
      mkdirSync(dirname(lockBackup), { recursive: true });
      cpSync(lockFile, lockBackup);
    }
  }
}

function adoptImportedDesign({
  workspaceRoot,
  analysis,
  sourceDir,
  artifactDir,
  draftPath,
  build,
}) {
  const finalDesign = join(workspaceRoot, "design.json");
  const finalProject = join(workspaceRoot, "hardware", analysis.project.name);
  const finalLock = `${finalProject}.lock.json`;
  const backupDir = join(artifactDir, "backup");
  const previousDesign = existsSync(finalDesign)
    ? readFileSync(finalDesign)
    : null;
  const previousName = previousProjectName(previousDesign);
  backupCurrentState({
    workspaceRoot,
    backupDir,
    projectNames: [previousName, analysis.project.name],
    designFile: finalDesign,
  });
  try {
    writeFileSync(finalDesign, readFileSync(draftPath));
    const lock = createProjectLock(finalDesign, build.targetDir);
    publishProject(
      build.targetDir,
      finalProject,
      join(
        workspaceRoot,
        "build",
        ".publish",
        `${analysis.project.name}-adopt-${process.pid}-${Date.now()}`,
      ),
      lock,
    );
  } catch (error) {
    if (previousDesign === null) {
      rmSync(finalDesign, { force: true });
    } else {
      writeFileSync(finalDesign, previousDesign);
    }
    throw error;
  }
  if (previousName && previousName !== analysis.project.name) {
    rmSync(join(workspaceRoot, "hardware", previousName), {
      recursive: true,
      force: true,
    });
    rmSync(join(workspaceRoot, "hardware", `${previousName}.lock.json`), {
      force: true,
    });
  }

  writeFileSync(
    join(artifactDir, "adoption.json"),
    `${JSON.stringify(
      {
        ok: true,
        source: sourceDir,
        design: finalDesign,
        hardware: finalProject,
        lock: finalLock,
        backup: backupDir,
        replacedProject: previousName,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  console.log(`Adopted ${analysis.project.name} into design.json.`);
  console.log(`Project: ${finalProject}`);
  if (previousName && previousName !== analysis.project.name) {
    console.log(`Removed previous generated project: ${previousName}`);
  }
  console.log(`Backup:  ${backupDir}`);
  return 0;
}

function verifyImportedBuild({
  workspaceRoot,
  analysis,
  sourceDir,
  artifactDir,
  draftPath,
  build,
  importCommand,
}) {
  const rebuilt = analyzeProject(build.targetDir);
  const modelComparison = compareProjectModels(analysis, rebuilt);
  const designComparison = compareDesignDocuments(
    analysis.design,
    rebuilt.design,
  );
  const parity = {
    ok: modelComparison.ok && designComparison.ok,
    model: modelComparison,
    design: designComparison,
  };
  const parityPath = join(artifactDir, "parity.json");
  const parityReportPath = join(artifactDir, "parity-report.md");
  writeFileSync(parityPath, `${JSON.stringify(parity, null, 2)}\n`, "utf8");
  writeFileSync(parityReportPath, renderParityReport(parity), "utf8");

  console.log(
    `Project parity: ${modelComparison.ok ? "passed" : `${modelComparison.totalDifferences} difference(s)`}`,
  );
  console.log(
    `Design parity:  ${designComparison.ok ? "passed" : `${designComparison.totalDifferences} difference(s)`}`,
  );
  console.log(`Parity report: ${parityReportPath}`);

  if (!parity.ok) {
    const differences = [
      ...modelComparison.differences.map((item) =>
        Object.assign({}, item, { section: "project" }),
      ),
      ...designComparison.differences.map((item) =>
        Object.assign({}, item, { section: "design" }),
      ),
    ];
    for (const difference of differences.slice(0, 20)) {
      console.error(
        `- ${difference.section}/${difference.category}: ${difference.message}`,
      );
    }
    return 1;
  }
  if (importCommand === "verify") {
    console.log("Import verification passed. Source project was not modified.");
    return 0;
  }
  return adoptImportedDesign({
    workspaceRoot,
    analysis,
    sourceDir,
    artifactDir,
    draftPath,
    build,
  });
}

if (!commands.has(command) || !input) {
  console.error(
    "Usage: bun scripts/import-project.js <inspect|extract|verify|adopt> <project-dir>",
  );
  process.exit(2);
}

let sourceDir;
try {
  sourceDir = normalizeProjectDir(input);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const analysis = analyzeProject(sourceDir);
const artifactDir = join(
  root,
  "build",
  "import",
  safeName(analysis.project.name),
);
const modelPath = join(artifactDir, "project-model.json");
const reportPath = join(artifactDir, "report.md");
const draftPath = join(artifactDir, "design.json");

mkdirSync(artifactDir, { recursive: true });
rmSync(join(artifactDir, "parity.json"), { force: true });
rmSync(join(artifactDir, "parity-report.md"), { force: true });
if (command === "adopt") {
  rmSync(join(artifactDir, "adoption.json"), { force: true });
}
writeFileSync(
  modelPath,
  `${JSON.stringify(
    {
      source: sourceDir,
      ...analysis.model,
      capabilities: {
        ok: analysis.ok,
        tombstones: analysis.tombstones,
        warnings: analysis.warnings,
        inferred: analysis.inferred,
        notRecovered: analysis.notRecovered,
        unsupported: analysis.unsupported,
        summary: summarizeIssues(analysis.unsupported),
      },
    },
    null,
    2,
  )}\n`,
  "utf8",
);
writeFileSync(reportPath, renderImportReport(analysis), "utf8");

if (command !== "inspect") {
  if (analysis.ok) {
    writeFileSync(
      draftPath,
      `${JSON.stringify(analysis.design, null, 2)}\n`,
      "utf8",
    );
  } else {
    rmSync(draftPath, { force: true });
  }
}

function printSummary() {
  console.log(
    `${analysis.project.name}: ${analysis.counts.sheets} sheet(s), ` +
      `${analysis.counts.parts} part(s), ${analysis.counts.blocks} block(s), ` +
      `${analysis.counts.tracks} track segment(s), ${analysis.counts.vias} via(s)`,
  );
  console.log(`Report: ${reportPath}`);
  console.log(`Model:  ${modelPath}`);
  if (!analysis.ok) {
    const groups = summarizeIssues(analysis.unsupported);
    console.log(
      `Unsupported: ${analysis.unsupported.length} issue(s) across ${groups.length} category(ies)`,
    );
  } else if (command !== "inspect") {
    console.log(`Draft:  ${draftPath}`);
  }
}

if (command === "inspect") {
  printSummary();
  if (!analysis.ok) {
    printIssueGroups(analysis.unsupported);
  }
  process.exit(0);
}

if (!analysis.ok) {
  console.error(`Import blocked for ${analysis.project.name}:`);
  printIssueGroups(analysis.unsupported, console.error);
  console.error(`See ${reportPath}`);
  process.exit(1);
}

if (command === "extract") {
  printSummary();
  process.exit(0);
}

const build = buildProjectToTemp({
  root,
  designFile: draftPath,
  projectName: analysis.project.name,
  reportFile: join(artifactDir, "build-report.json"),
  strict: true,
  prefix: "easyeda-import-work",
});

let exitCode = 1;
try {
  if (build.exitCode === 0) {
    exitCode = verifyImportedBuild({
      workspaceRoot: root,
      analysis,
      sourceDir,
      artifactDir,
      draftPath,
      build,
      importCommand: command,
    });
  } else {
    console.error("Import rebuild failed before parity comparison.");
  }
} catch (error) {
  console.error(`Import failed: ${error.message}`);
  exitCode = 1;
} finally {
  build.cleanup();
}

process.exit(exitCode);
