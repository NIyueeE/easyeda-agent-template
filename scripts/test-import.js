#!/usr/bin/env bun

import {
  appendFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildProjectToTemp } from "./lib/project-build.js";
import {
  analyzeProject,
  compareDesignDocuments,
  compareProjectModels,
} from "./lib/project-model.js";

const require = createRequire(import.meta.url);
const E = require("../vendor/easyeda-eprj3-skill/scripts/lib/eprj3.js");
const root = resolve(import.meta.dir, "..");
const designFile = join(root, "design.json");
const design = JSON.parse(readFileSync(designFile, "utf8"));
const projectName = String(design.name ?? "").trim();
const projectDir = join(root, "hardware", projectName);
const fallbackSheetNames = [design.sheet?.name ?? "P1"];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

assert(projectName, "design.json must define a project name");

function nearly(left, right) {
  return Math.abs(Number(left) - Number(right)) <= 0.01;
}

function pointKey(points) {
  return points.map(
    ([x, y]) =>
      `${Math.round(Number(x) * 1000) / 1000},${Math.round(Number(y) * 1000) / 1000}`,
  );
}

function sortedStrings(values) {
  return values.map((value) => JSON.stringify(value)).toSorted();
}

function sameMultiset(left, right, label) {
  const first = sortedStrings(left);
  const second = sortedStrings(right);
  assert(
    JSON.stringify(first) === JSON.stringify(second),
    `${label} mismatch (${first.length} source, ${second.length} extracted)`,
  );
}

function sortedObject(object) {
  return Object.fromEntries(
    Object.entries(object).toSorted(([left], [right]) =>
      left.localeCompare(right),
    ),
  );
}

function collectFiles(directory, suffix) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...collectFiles(path, suffix));
    } else if (entry.isFile() && entry.name.endsWith(suffix)) {
      found.push(path);
    }
  }
  return found.toSorted();
}

function sheetName(names, index) {
  return names[Math.max(0, Number(index ?? 1) - 1)] ?? "";
}

function comparePlaceMap(label, left, right) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    const first = left[key];
    const second = right[key];
    assert(
      first &&
        second &&
        nearly(first[0], second[0]) &&
        nearly(first[1], second[1]) &&
        nearly(first[2], second[2]),
      `${label} differs for ${key}: ${JSON.stringify(first)} vs ${JSON.stringify(second)}`,
    );
  }
}

function segmentKeys(tracks) {
  const keys = [];
  for (const track of tracks) {
    for (let index = 1; index < track.points.length; index += 1) {
      const first = pointKey([track.points[index - 1]])[0];
      const second = pointKey([track.points[index]])[0];
      keys.push(
        JSON.stringify([
          String(track.net ?? ""),
          Number(track.layer),
          Math.round(Number(track.width) * 1000) / 1000,
          [first, second].toSorted(),
        ]),
      );
    }
  }
  return keys.toSorted();
}

function wireFingerprint(wires, names) {
  const keys = [];
  for (const wire of wires) {
    const points = wire.points ?? [];
    for (let index = 1; index < points.length; index += 1) {
      const first = pointKey([points[index - 1]])[0];
      const second = pointKey([points[index]])[0];
      keys.push(
        JSON.stringify([
          sheetName(names, wire.sheet),
          String(wire.net ?? ""),
          [first, second].toSorted(),
        ]),
      );
    }
  }
  return keys.toSorted();
}

function terminalFingerprint(terminals, names) {
  return terminals
    .map((terminal) =>
      JSON.stringify([
        sheetName(names, terminal.sheet),
        String(terminal.net ?? ""),
        terminal.kind,
        pointKey([terminal.at])[0],
      ]),
    )
    .toSorted();
}

function checkSupportedProject() {
  const analysis = analyzeProject(projectDir);
  assert(
    analysis.ok,
    `current project should be supported: ${JSON.stringify(analysis.unsupported)}`,
  );
  assert(analysis.design, "current project design draft was not produced");
  assert(
    analysis.design.parts.length === design.parts.length,
    "part count differs",
  );
  assert(
    analysis.counts.libraries > 0,
    "embedded symbol and footprint libraries were not preserved",
  );
  if (Array.isArray(design.sheetNames) && design.sheetNames.length > 0) {
    sameMultiset(design.sheetNames, analysis.design.sheetNames, "sheet names");
  }
  assert(
    analysis.design.sheet.schematic ===
      (design.sheet?.schematic ?? "Schematic1"),
    "schematic document name differs",
  );
  assert(
    analysis.design.pcbName === (design.pcbName ?? "PCB1"),
    "PCB document name differs",
  );

  const extractedById = new Map(
    analysis.design.parts.map((part) => [part.id, part]),
  );
  for (const part of design.parts) {
    const extracted = extractedById.get(part.id);
    assert(extracted, `missing part ${part.id}`);
    if (part.lcsc) {
      assert(extracted.lcsc === part.lcsc, `${part.id}: lcsc differs`);
    }
    assert(extracted.ic === undefined, `${part.id}: draft uses ic lookup`);
    assert(extracted.symbol, `${part.id}: symbol library missing`);
    assert(extracted.footprint, `${part.id}: footprint library missing`);
    assert(
      analysis.design.libraries[extracted.symbol]?.kind === "symbol",
      `${part.id}: symbol library kind differs`,
    );
    assert(
      analysis.design.libraries[extracted.footprint]?.kind === "footprint",
      `${part.id}: footprint library kind differs`,
    );
    assert(
      JSON.stringify(sortedObject(part.pins ?? {})) ===
        JSON.stringify(sortedObject(extracted.pins ?? {})),
      `${part.id}: pin map differs`,
    );
  }

  comparePlaceMap(
    "schematic placement",
    design.sch?.place ?? {},
    analysis.design.sch.place,
  );
  comparePlaceMap(
    "PCB placement",
    design.pcb?.place ?? {},
    analysis.design.pcb.place,
  );

  sameMultiset(
    wireFingerprint(
      design.sch?.wires ?? [],
      design.sheetNames?.length ? design.sheetNames : fallbackSheetNames,
    ),
    wireFingerprint(analysis.design.sch.wires, analysis.design.sheetNames),
    "schematic wires",
  );
  for (const key of ["flags", "ports"]) {
    sameMultiset(
      terminalFingerprint(
        design.sch?.[key] ?? [],
        design.sheetNames?.length ? design.sheetNames : fallbackSheetNames,
      ),
      terminalFingerprint(analysis.design.sch[key], analysis.design.sheetNames),
      `schematic ${key}`,
    );
  }

  if ((design.blocks ?? []).length > 0) {
    sameMultiset(
      design.blocks.map((block, index) => [
        sheetName(
          design.sheetNames?.length ? design.sheetNames : fallbackSheetNames,
          block.sheet,
        ),
        block.title ?? "",
        block.desc ?? "",
        [...(block.parts ?? [])].toSorted(),
        design.sch?.frames?.[String(index + 1)]?.map(
          (value) => Math.round(Number(value) * 1000) / 1000,
        ) ?? null,
      ]),
      analysis.model.schematic.blocks.map((block) => [
        block.sheetTitle,
        block.title ?? "",
        block.desc ?? "",
        [...(block.parts ?? [])].toSorted(),
        block.frame?.map((value) => Math.round(Number(value) * 1000) / 1000) ??
          null,
      ]),
      "blocks and frames",
    );
  }

  for (const field of ["width", "height", "layers"]) {
    assert(
      nearly(design.board?.[field], analysis.design.board?.[field]),
      `board ${field} differs`,
    );
  }
  assert(
    JSON.stringify(sortedObject(design.pcb?.rules ?? {})) ===
      JSON.stringify(sortedObject(analysis.design.pcb.rules ?? {})),
    "PCB rules differ",
  );
  if (design.pcb?.mode) {
    assert(design.pcb.mode === analysis.design.pcb.mode, "PCB mode differs");
  }
  sameMultiset(
    segmentKeys(design.pcb?.tracks ?? []),
    segmentKeys(analysis.design.pcb.tracks),
    "PCB tracks",
  );
  sameMultiset(
    (design.pcb?.vias ?? []).map((via) => [
      String(via.net ?? ""),
      pointKey([via.at])[0],
      Math.round(Number(via.diameter) * 1000) / 1000,
      Math.round(Number(via.drill) * 1000) / 1000,
    ]),
    analysis.design.pcb.vias.map((via) => [
      String(via.net ?? ""),
      pointKey([via.at])[0],
      Math.round(Number(via.diameter) * 1000) / 1000,
      Math.round(Number(via.drill) * 1000) / 1000,
    ]),
    "PCB vias",
  );
  assert(
    JSON.stringify(sortedObject(design.powers ?? {})) ===
      JSON.stringify(sortedObject(analysis.design.powers ?? {})),
    "power directions differ",
  );
}

function checkTombstonesIgnored() {
  const temp = mkdtempSync(join(tmpdir(), "easyeda-import-test-"));
  try {
    const project = join(temp, projectName);
    cpSync(projectDir, project, { recursive: true });
    const pcbFile = collectFiles(project, ".epcb2")[0];
    const sheetFile = collectFiles(project, ".esch2")[0];
    appendFileSync(
      pcbFile,
      '\n{"type":"LINE","ticket":999998,"id":"tomb-line"}|||\n',
    );
    appendFileSync(
      sheetFile,
      '\n{"type":"ATTR","ticket":999997,"id":"tomb-attr"}|||\n',
    );
    const baseline = analyzeProject(projectDir);
    const analysis = analyzeProject(project);
    assert(analysis.ok, "tombstone records blocked import");
    assert(
      analysis.tombstones >= 2,
      `expected tombstones to be counted, got ${analysis.tombstones}`,
    );
    assert(
      analysis.counts.tracks === baseline.counts.tracks,
      "tombstone changed track count",
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function checkWireNetInference() {
  const temp = mkdtempSync(join(tmpdir(), "easyeda-import-test-"));
  try {
    const project = join(temp, projectName);
    cpSync(projectDir, project, { recursive: true });
    let tested = false;
    for (const sheet of collectFiles(project, ".esch2")) {
      const lines = readFileSync(sheet, "utf8").split(/\r?\n/u);
      const live = lines
        .map((line, index) => ({
          index,
          record: E.parseRecord(line),
        }))
        .filter((item) => item.record);
      const attrsByParent = new Map();
      for (const { record } of live) {
        if (record.type !== "ATTR" || !record.body?.parentId) {
          continue;
        }
        const list = attrsByParent.get(record.body.parentId) ?? [];
        list.push(record);
        attrsByParent.set(record.body.parentId, list);
      }

      let targetWire = null;
      let flagNet = null;
      for (const { record } of live) {
        if (record.type !== "COMPONENT") {
          continue;
        }
        const attrs = attrsByParent.get(record.id) ?? [];
        const globalNet = attrs.find(
          (attr) => attr.body?.key === "Global Net Name",
        );
        if (!globalNet) {
          continue;
        }
        const x = Number(record.body.x);
        const y = Number(record.body.y);
        const line = live.find(
          ({ record: candidate }) =>
            candidate.type === "LINE" &&
            ((Number(candidate.body.startX) === x &&
              Number(candidate.body.startY) === y) ||
              (Number(candidate.body.endX) === x &&
                Number(candidate.body.endY) === y)),
        );
        if (line) {
          targetWire = line.record.body.lineGroup;
          flagNet = String(globalNet.body.value);
          break;
        }
      }
      if (!targetWire) {
        continue;
      }
      const netAttr = live.find(
        ({ record }) =>
          record.type === "ATTR" &&
          record.body?.parentId === targetWire &&
          record.body?.key === "NET",
      );
      if (!netAttr) {
        continue;
      }
      lines[netAttr.index] = E.formatRecord(
        netAttr.record.head,
        Object.assign({}, netAttr.record.body, { value: "" }),
      );
      writeFileSync(sheet, `${lines.join("\n")}\n`, "utf8");
      tested = true;

      const analysis = analyzeProject(project);
      assert(analysis.ok, "wire without saved NET value blocked import");
      assert(
        analysis.inferred.some((item) => item.field === "sch.wires[].net"),
        "inferred wire net was not reported",
      );
      assert(
        analysis.design.sch.wires.some((wire) => wire.net === flagNet),
        `inferred net ${flagNet} was not recovered`,
      );
      return;
    }
    assert(
      tested,
      "wire net inference test requires a connected power flag and wire in the project",
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function checkUnsupportedRejected() {
  const temp = mkdtempSync(join(tmpdir(), "easyeda-import-test-"));
  try {
    const project = join(temp, projectName);
    cpSync(projectDir, project, { recursive: true });
    const pcbFile = collectFiles(project, ".epcb2")[0];
    appendFileSync(
      pcbFile,
      '\n{"type":"POUR","ticket":999999,"id":"pour-test"}||{"layerId":1,"netName":"GND"}|\n',
    );
    const analysis = analyzeProject(project);
    assert(!analysis.ok, "POUR project was incorrectly accepted");
    assert(
      analysis.unsupported.some(
        (item) =>
          item.code === "UNSUPPORTED_PCB_RECORD" ||
          item.code === "COPPER_POURS",
      ),
      "POUR project did not report an unsupported feature",
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function checkOfflineRoundTrip() {
  const temp = mkdtempSync(join(tmpdir(), "easyeda-roundtrip-test-"));
  const draftPath = join(temp, "design.json");
  const reportPath = join(temp, "build-report.json");
  try {
    const source = analyzeProject(projectDir);
    writeFileSync(
      draftPath,
      `${JSON.stringify(source.design, null, 2)}\n`,
      "utf8",
    );
    const build = buildProjectToTemp({
      root,
      designFile: draftPath,
      projectName: source.project.name,
      reportFile: reportPath,
      strict: false,
      prefix: "easyeda-roundtrip-work",
      quiet: true,
      clientImport: false,
    });
    try {
      assert(
        build.exitCode === 0,
        "offline embedded-library round-trip build failed",
      );
      const rebuilt = analyzeProject(build.targetDir);
      assert(
        rebuilt.ok,
        `rebuilt project is unsupported: ${JSON.stringify(rebuilt.unsupported)}`,
      );
      const modelComparison = compareProjectModels(source, rebuilt);
      assert(
        modelComparison.ok,
        `project model round-trip failed: ${JSON.stringify(modelComparison.differences)}`,
      );
      const designComparison = compareDesignDocuments(
        source.design,
        rebuilt.design,
      );
      assert(
        designComparison.ok,
        `design round-trip failed: ${JSON.stringify(designComparison.differences)}`,
      );
    } finally {
      build.cleanup();
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

checkSupportedProject();
checkTombstonesIgnored();
checkWireNetInference();
checkUnsupportedRejected();
checkOfflineRoundTrip();
console.log(
  `Import self-test passed for ${projectName}: embedded libraries, ` +
    "round-trip parity, tombstones, net inference, and fail-closed checks are clean.",
);
