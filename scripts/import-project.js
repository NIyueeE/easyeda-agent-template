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
  compareProjectModels,
  normalizeProjectDir,
  renderImportReport,
  renderParityReport,
  safeName,
} from "./lib/project-model.js";
import { buildProjectToTemp } from "./lib/project-build.js";
import { publishProject } from "./lib/project-publish.js";
import { createProjectLock } from "./project-lock.js";

const root = resolve(import.meta.dir, "..");
const command = process.argv[2];
const input = process.argv[3];
const commands = new Set(["inspect", "extract", "verify", "adopt"]);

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
writeFileSync(
  modelPath,
  `${JSON.stringify({
    source: sourceDir,
    ...analysis.model,
    capabilities: {
      ok: analysis.ok,
      inferred: analysis.inferred,
      notRecovered: analysis.notRecovered,
      unsupported: analysis.unsupported,
    },
  }, null, 2)}\n`,
  "utf8",
);
writeFileSync(reportPath, renderImportReport(analysis), "utf8");

if (command !== "inspect") {
  if (analysis.ok) {
    writeFileSync(draftPath, `${JSON.stringify(analysis.design, null, 2)}\n`, "utf8");
  } else {
    rmSync(draftPath, { force: true });
  }
}

function printSummary() {
  console.log(
    `${analysis.project.name}: ${analysis.counts.sheets} sheet(s), `
    + `${analysis.counts.parts} part(s), ${analysis.counts.blocks} block(s), `
    + `${analysis.counts.tracks} track segment(s), ${analysis.counts.vias} via(s)`,
  );
  console.log(`Report: ${reportPath}`);
  console.log(`Model:  ${modelPath}`);
  if (!analysis.ok) {
    console.log(`Unsupported: ${analysis.unsupported.length} issue(s)`);
  } else if (command !== "inspect") {
    console.log(`Draft:  ${draftPath}`);
  }
}

if (command === "inspect") {
  printSummary();
  if (!analysis.ok) {
    for (const issue of analysis.unsupported) {
      console.log(`- ${issue.code}: ${issue.message}`);
    }
  }
  process.exit(0);
}

if (!analysis.ok) {
  console.error(`Import blocked for ${analysis.project.name}:`);
  for (const issue of analysis.unsupported) {
    console.error(`- ${issue.code}: ${issue.message}`);
  }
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
  if (build.exitCode !== 0) {
    console.error("Import rebuild failed before parity comparison.");
  } else {
    const rebuilt = analyzeProject(build.targetDir);
    const comparison = compareProjectModels(analysis, rebuilt);
    const parityPath = join(artifactDir, "parity.json");
    const parityReportPath = join(artifactDir, "parity-report.md");
    writeFileSync(
      parityPath,
      `${JSON.stringify(comparison, null, 2)}\n`,
      "utf8",
    );
    writeFileSync(
      parityReportPath,
      renderParityReport(comparison),
      "utf8",
    );

    console.log(
      `Semantic parity: ${comparison.ok ? "passed" : `${comparison.totalDifferences} difference(s)`}`,
    );
    console.log(`Parity report: ${parityReportPath}`);

    if (!comparison.ok) {
      for (const difference of comparison.differences.slice(0, 20)) {
        console.error(`- ${difference.category}: ${difference.message}`);
      }
    } else if (command === "verify") {
      console.log("Import verification passed. Source project was not modified.");
      exitCode = 0;
    } else {
      const finalDesign = join(root, "design.json");
      const finalProject = join(root, "hardware", analysis.project.name);
      const finalLock = `${finalProject}.lock.json`;
      const backupDir = join(artifactDir, "backup");
      rmSync(backupDir, { recursive: true, force: true });
      mkdirSync(backupDir, { recursive: true });

      if (existsSync(finalDesign)) {
        cpSync(finalDesign, join(backupDir, "design.json"));
      }
      if (existsSync(finalProject)) {
        const projectBackup = join(
          backupDir,
          "hardware",
          analysis.project.name,
        );
        mkdirSync(dirname(projectBackup), { recursive: true });
        cpSync(finalProject, projectBackup, { recursive: true });
      }
      if (existsSync(finalLock)) {
        const lockBackup = join(backupDir, "hardware", `${analysis.project.name}.lock.json`);
        mkdirSync(dirname(lockBackup), { recursive: true });
        cpSync(finalLock, lockBackup);
      }

      const previousDesign = existsSync(finalDesign)
        ? readFileSync(finalDesign)
        : null;
      try {
        writeFileSync(finalDesign, readFileSync(draftPath));
        const lock = createProjectLock(finalDesign, build.targetDir);
        publishProject(
          build.targetDir,
          finalProject,
          join(
            root,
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

      writeFileSync(
        join(artifactDir, "adoption.json"),
        `${JSON.stringify({
          ok: true,
          source: sourceDir,
          design: finalDesign,
          hardware: finalProject,
          lock: finalLock,
          backup: backupDir,
        }, null, 2)}\n`,
        "utf8",
      );
      console.log(`Adopted ${analysis.project.name} into design.json.`);
      console.log(`Project: ${finalProject}`);
      console.log(`Backup:  ${backupDir}`);
      exitCode = 0;
    }
  }
} catch (error) {
  console.error(`Import failed: ${error.message}`);
  exitCode = 1;
} finally {
  build.cleanup();
}

process.exit(exitCode);
