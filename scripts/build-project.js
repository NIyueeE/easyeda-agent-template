import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildProjectToTemp } from "./lib/project-build.js";
import { publishProject } from "./lib/project-publish.js";
import { createProjectLock } from "./project-lock.js";

const root = resolve(import.meta.dir, "..");
const designPath = join(root, "design.json");
const design = JSON.parse(readFileSync(designPath, "utf8"));
const projectName = design.name;
const finalProjectDir = join(root, "hardware", projectName);
const buildReport = join(root, "build", "build-report.json");
const mode = process.argv.includes("--verify") ? "verify" : "build";

const result = buildProjectToTemp({
  root,
  designFile: designPath,
  projectName,
  reportFile: buildReport,
  strict: false,
});
try {
  if (result.exitCode === 0 && mode === "build") {
    const publishWorkDir = join(
      root,
      "build",
      ".publish",
      `${projectName}-${process.pid}-${Date.now()}`,
    );
    const lock = createProjectLock(designPath, result.targetDir);
    publishProject(result.targetDir, finalProjectDir, publishWorkDir, lock);
    console.log(`Published generated project and lock for ${projectName}`);
  }

  if (result.exitCode === 0 && mode === "verify") {
    console.log("Clean client build verification passed.");
  }
} finally {
  result.cleanup();
}

if (result.exitCode !== 0) process.exit(result.exitCode);
