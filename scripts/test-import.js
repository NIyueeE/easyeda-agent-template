#!/usr/bin/env bun

import {
  appendFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { analyzeProject } from "./lib/project-model.js";

const root = resolve(import.meta.dir, "..");
const sampleDir = join(root, "hardware", "example-env-sensor");
const original = JSON.parse(readFileSync(join(root, "design.json"), "utf8"));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function nearly(left, right) {
  return Math.abs(Number(left) - Number(right)) <= 0.01;
}

function pointKey(points) {
  return points.map(([x, y]) => `${Math.round(Number(x) * 1000) / 1000},${Math.round(Number(y) * 1000) / 1000}`);
}

function segmentKeys(tracks) {
  const keys = [];
  for (const track of tracks) {
    for (let index = 1; index < track.points.length; index += 1) {
      const a = pointKey([track.points[index - 1]])[0];
      const b = pointKey([track.points[index]])[0];
      keys.push(JSON.stringify([
        track.net,
        Number(track.layer),
        Math.round(Number(track.width) * 1000) / 1000,
        [a, b].sort(),
      ]));
    }
  }
  return keys.sort();
}

function sortedStrings(values) {
  return values.map((value) => JSON.stringify(value)).sort();
}

function sameMultiset(left, right, label) {
  const a = sortedStrings(left);
  const b = sortedStrings(right);
  assert(
    JSON.stringify(a) === JSON.stringify(b),
    `${label} mismatch (${a.length} source, ${b.length} extracted)`,
  );
}

function sortedObject(object) {
  return Object.fromEntries(
    Object.entries(object).sort(([left], [right]) => left.localeCompare(right)),
  );
}

function checkSupportedSample() {
  const analysis = analyzeProject(sampleDir);
  assert(analysis.ok, `sample should be supported: ${JSON.stringify(analysis.unsupported)}`);
  assert(analysis.unsupported.length === 0, "sample has unsupported features");
  assert(analysis.design, "sample design draft was not produced");

  const expected = {
    sheets: 2,
    parts: 30,
    blocks: 4,
    wires: 167,
    flags: 53,
    ports: 26,
    tracks: 315,
    vias: 70,
    layers: 4,
  };
  for (const [key, value] of Object.entries(expected)) {
    assert(
      analysis.counts[key] === value,
      `${key}: expected ${value}, got ${analysis.counts[key]}`,
    );
  }
  assert(
    analysis.design.board.width === 2600 && analysis.design.board.height === 1600,
    "board outline changed",
  );
  assert(
    JSON.stringify([...original.sheetNames].sort())
      === JSON.stringify([...analysis.design.sheetNames].sort()),
    "sheet names differ",
  );

  const extractedById = new Map(analysis.design.parts.map((part) => [part.id, part]));
  for (const part of original.parts) {
    const extracted = extractedById.get(part.id);
    assert(extracted, `missing part ${part.id}`);
    assert(extracted.ic === part.ic, `${part.id}: ic differs`);
    assert(extracted.lcsc === part.lcsc, `${part.id}: lcsc differs`);
    assert(
      JSON.stringify(sortedObject(part.pins)) === JSON.stringify(sortedObject(extracted.pins)),
      `${part.id}: pin map differs`,
    );
  }
  for (const ref of Object.keys(original.sch.place)) {
    const expectedPose = original.sch.place[ref];
    const actualPose = analysis.design.sch.place[ref];
    assert(
      actualPose
      && nearly(expectedPose[0], actualPose[0])
      && nearly(expectedPose[1], actualPose[1])
      && nearly(expectedPose[2], actualPose[2]),
      `${ref}: schematic placement differs`,
    );
  }
  for (const ref of Object.keys(original.pcb.place)) {
    const expectedPose = original.pcb.place[ref];
    const actualPose = analysis.design.pcb.place[ref];
    assert(
      actualPose
      && nearly(expectedPose[0], actualPose[0])
      && nearly(expectedPose[1], actualPose[1])
      && nearly(expectedPose[2], actualPose[2]),
      `${ref}: PCB placement differs`,
    );
  }

  sameMultiset(
    segmentKeys(original.pcb.tracks),
    segmentKeys(analysis.design.pcb.tracks),
    "PCB tracks",
  );
  sameMultiset(
    original.pcb.vias.map((via) => [
      via.net,
      pointKey([via.at])[0],
      via.diameter,
      via.drill,
    ]),
    analysis.design.pcb.vias.map((via) => [
      via.net,
      pointKey([via.at])[0],
      via.diameter,
      via.drill,
    ]),
    "PCB vias",
  );

  const originalSheet = (index) => original.sheetNames[index - 1];
  const extractedSheet = (index) => analysis.design.sheetNames[index - 1];
  sameMultiset(
    original.sch.wires.map((wire) => [
      originalSheet(wire.sheet),
      wire.net,
      pointKey(wire.points),
    ]),
    analysis.design.sch.wires.map((wire) => [
      extractedSheet(wire.sheet),
      wire.net,
      pointKey(wire.points),
    ]),
    "schematic wires",
  );
  for (const key of ["flags", "ports"]) {
    sameMultiset(
      original.sch[key].map((item) => [
        originalSheet(item.sheet),
        item.net,
        item.kind,
        pointKey([item.at])[0],
      ]),
      analysis.design.sch[key].map((item) => [
        extractedSheet(item.sheet),
        item.net,
        item.kind,
        pointKey([item.at])[0],
      ]),
      `schematic ${key}`,
    );
  }

  sameMultiset(
    original.blocks.map((block, index) => [
      originalSheet(block.sheet),
      block.title,
      block.desc ?? "",
      [...block.parts].sort(),
      original.sch.frames?.[String(index + 1)] ?? null,
    ]),
    analysis.model.schematic.blocks.map((block) => [
      block.sheetTitle,
      block.title,
      block.desc,
      [...block.parts].sort(),
      block.frame,
    ]),
    "blocks and frames",
  );
  assert(
    JSON.stringify(original.board) === JSON.stringify(analysis.design.board),
    "board definition differs",
  );
  assert(
    JSON.stringify(original.pcb.rules) === JSON.stringify(analysis.design.pcb.rules),
    "inferred DRC rules differ from the sample declaration",
  );
  assert(
    JSON.stringify(sortedObject(original.powers)) === JSON.stringify(sortedObject(analysis.design.powers)),
    "power directions differ",
  );
}

function checkUnsupportedRejected() {
  const temp = mkdtempSync(join(tmpdir(), "easyeda-import-test-"));
  try {
    const project = join(temp, "example-env-sensor");
    cpSync(sampleDir, project, { recursive: true });
    appendFileSync(
      join(project, "pcb", "Env_Sensor.epcb2"),
      '{"type":"POUR","ticket":999999,"id":"pour-test"}||{"layerId":1,"netName":"GND"}|\n',
    );
    const analysis = analyzeProject(project);
    assert(!analysis.ok, "POUR project was incorrectly accepted");
    assert(
      analysis.unsupported.some((item) => (
        item.code === "UNSUPPORTED_PCB_RECORD" || item.code === "COPPER_POURS"
      )),
      "POUR project did not report an unsupported feature",
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

checkSupportedSample();
checkUnsupportedRejected();
console.log("Import self-test passed: sample projection and fail-closed checks are clean.");
