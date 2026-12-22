import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const argv = process.argv.slice(2);

function option(name) {
  const index = argv.indexOf(name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : null;
}

const designFile = resolve(root, option("--design") ?? "design.json");
const design = JSON.parse(readFileSync(designFile, "utf8"));
const projectName = String(design.name ?? "").trim();
if (!projectName) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

const projectDir = resolve(
  root,
  option("--dir") ?? join("hardware", projectName),
);
const out = resolve(root, option("--out") ?? join("build", "netlist-audit.json"));
const officialNetlist = join(
  root,
  "vendor",
  "easyeda-eprj3-skill",
  "scripts",
  "netlist.js",
);

const result = spawnSync(
  process.execPath,
  [
    officialNetlist,
    "--dir",
    projectDir,
    "--design",
    designFile,
    "--audit",
    out,
  ],
  { cwd: root, env: process.env, stdio: "inherit" },
);
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
if (result.status !== 0) process.exit(result.status ?? 1);

let audit;
try {
  audit = JSON.parse(readFileSync(out, "utf8"));
} catch (error) {
  console.error(`Unable to read netlist audit ${out}: ${error.message}`);
  process.exit(1);
}

const mechanical = audit.mechanical ?? {};
if (mechanical.ok !== true) {
  const details = [];
  if (mechanical.diff && mechanical.diff.ok !== true) {
    details.push(`${mechanical.diff.nets?.length ?? "some"} spec/built net difference(s)`);
  }
  if (mechanical.netcheck && mechanical.netcheck.match !== true) {
    details.push(`${mechanical.netcheck.issues?.length ?? "some"} netcheck issue(s)`);
  }
  console.error(
    `Netlist audit gate failed${details.length ? `: ${details.join(", ")}` : ""}. `
    + `See ${out}`,
  );
  process.exit(1);
}

console.log(`Netlist audit gate passed: ${out}`);
