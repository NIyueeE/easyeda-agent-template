#!/usr/bin/env bun

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const D = require("../vendor/easyeda-eprj3-skill/scripts/lib/design.js");
const DRCP = require("../vendor/easyeda-eprj3-skill/scripts/lib/drc.js");

const root = resolve(import.meta.dir, "..");
const argv = process.argv.slice(2);
const json = argv.includes("--json");

function option(name) {
  const index = argv.indexOf(name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : null;
}

const designFile = resolve(root, option("--design") ?? "design.json");
const design = D.readDesign(designFile);
const projectDir = resolve(
  root,
  option("--dir") ?? join("hardware", design.name),
);
const errors = [];

function fail(message) {
  errors.push(message);
}

function near(left, right, tolerance = 0.01) {
  return Math.abs(Number(left) - Number(right)) <= tolerance;
}

function normalizedAngle(value) {
  return ((Number(value) || 0) % 360 + 360) % 360;
}

function samePose(actual, expected) {
  return (
    Array.isArray(actual)
    && Array.isArray(expected)
    && near(actual[0], expected[0])
    && near(actual[1], expected[1])
    && near(normalizedAngle(actual[2]), normalizedAngle(expected[2]))
  );
}

function numberKey(value) {
  return Number(value).toFixed(3);
}

function segmentKey(net, layer, width, x1, y1, x2, y2) {
  const a = [Number(x1), Number(y1)];
  const b = [Number(x2), Number(y2)];
  const [start, end] = a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])
    ? [a, b]
    : [b, a];
  return [
    net,
    layer,
    numberKey(width),
    `${numberKey(start[0])},${numberKey(start[1])}`,
    `${numberKey(end[0])},${numberKey(end[1])}`,
  ].join("|");
}

function multisetDiff(expected, actual) {
  const counts = new Map();
  for (const item of expected) counts.set(item, (counts.get(item) ?? 0) + 1);
  for (const item of actual) counts.set(item, (counts.get(item) ?? 0) - 1);
  return {
    missing: [...counts].filter(([, count]) => count > 0).flatMap(([key, count]) => Array(count).fill(key)),
    extra: [...counts].filter(([, count]) => count < 0).flatMap(([key, count]) => Array(-count).fill(key)),
  };
}

function parseDocFile(file) {
  const docs = [];
  let current = null;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const separator = line.indexOf("||");
    if (separator < 0) continue;
    let head;
    let body;
    try {
      head = JSON.parse(line.slice(0, separator));
      body = JSON.parse(line.slice(separator + 2).replace(/\|\s*$/, ""));
    } catch {
      continue;
    }
    if (head.type === "DOCHEAD") {
      current = { head: body, records: [] };
      docs.push(current);
    } else if (current) {
      current.records.push({ head, body });
    }
  }
  return docs;
}

function expectedSheetTitles() {
  const titles = [];
  const used = new Set();
  for (let sheet = 1; sheet <= design.sheets; sheet += 1) {
    let title = design.sheetNames?.[sheet - 1]
      || (design.sheets <= 1 ? design.sheet : null)
      || (design.blocks.find((block) => block.sheet === sheet)?.title || `P${sheet}`);
    title = String(title).replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 40) || `P${sheet}`;
    if (used.has(title)) title = `${title} ${sheet}`;
    used.add(title);
    titles.push(title);
  }
  return titles;
}

function designTracks() {
  const segments = [];
  for (const track of design.pcbSpec.tracks ?? []) {
    for (let i = 1; i < track.points.length; i += 1) {
      const [x1, y1] = track.points[i - 1];
      const [x2, y2] = track.points[i];
      segments.push(segmentKey(track.net, track.layer, track.width, x1, y1, x2, y2));
    }
  }
  return segments;
}

function designVias() {
  return (design.pcbSpec.vias ?? []).map((via) => [
    via.net,
    numberKey(via.at[0]),
    numberKey(via.at[1]),
    numberKey(via.diameter),
    numberKey(via.drill),
  ].join("|"));
}

function componentPoses(records, angleField) {
  const designators = new Map();
  for (const { head, body } of records) {
    if (
      head.type === "ATTR"
      && body.key === "Designator"
      && body.parentId
      && body.value !== null
      && body.value !== undefined
      && body.value !== ""
    ) {
      designators.set(body.parentId, String(body.value));
    }
  }
  const poses = new Map();
  for (const { head, body } of records) {
    if (head.type !== "COMPONENT") continue;
    const ref = designators.get(head.id);
    if (!ref || ref === "?") continue;
    const pose = [Number(body.x), Number(body.y), normalizedAngle(body[angleField])];
    if (!poses.has(ref)) poses.set(ref, []);
    poses.get(ref).push(pose);
  }
  for (const list of poses.values()) {
    list.sort((left, right) => left[0] - right[0] || left[1] - right[1] || left[2] - right[2]);
  }
  return poses;
}

function pushPoseDifference(label, actual, expected) {
  const actualRefs = new Set(actual.keys());
  const expectedRefs = new Set(expected.keys());
  for (const ref of expectedRefs) {
    if (!actualRefs.has(ref)) {
      fail(`${label}: ${ref} is in design.json but missing from the generated project`);
      continue;
    }
    const expectedPoses = expected.get(ref);
    const actualPoses = actual.get(ref);
    if (expectedPoses.length !== actualPoses.length) {
      fail(
        `${label}: ${ref} has ${expectedPoses.length} placement(s) in design.json `
        + `but ${actualPoses.length} in the generated project`,
      );
      continue;
    }
    for (let i = 0; i < expectedPoses.length; i += 1) {
      if (!samePose(actualPoses[i], expectedPoses[i])) {
        fail(
          `${label}: ${ref} design ${JSON.stringify(expectedPoses[i])} `
          + `!= generated ${JSON.stringify(actualPoses[i])}`,
        );
        break;
      }
    }
  }
  for (const ref of actualRefs) {
    if (!expectedRefs.has(ref)) {
      fail(`${label}: generated project contains ${ref}, which is absent from design.json`);
    }
  }
}

let report;
try {
  if (
    design.meta?.layers !== undefined
    && Number(design.meta.layers) !== Number(design.board.layers)
  ) {
    fail(
      `metadata layers: meta.layers "${design.meta.layers}" `
      + `!= board.layers "${design.board.layers}"`,
    );
  }

  if (!existsSync(projectDir)) throw new Error(`generated project not found: ${projectDir}`);
  const indexes = readdirSync(projectDir).filter((name) => name.endsWith(".eprj3"));
  if (indexes.length !== 1) {
    throw new Error(`expected one .eprj3 index in ${projectDir}, found ${indexes.length}`);
  }

  const indexFile = join(projectDir, indexes[0]);
  const index = JSON.parse(readFileSync(indexFile, "utf8"));
  if (index.format !== "folder") fail("project index is not in folder format");
  if (index.name !== design.name) {
    fail(`project name: design "${design.name}" != generated "${index.name}"`);
  }

  const pcbEntries = Object.values(index.profile?.pcbs ?? {});
  const pcbMeta = pcbEntries.find((entry) => entry.title === design.pcb);
  if (!pcbMeta) {
    fail(`PCB name: design "${design.pcb}" is not present in the generated project`);
  }

  const schematicEntries = Object.values(index.profile?.schematics ?? {});
  const schematicMeta = schematicEntries.find((entry) => entry.name === design.schematic);
  if (!schematicMeta) {
    fail(`schematic name: design "${design.schematic}" is not present in the generated project`);
  }

  const expectedTitles = expectedSheetTitles();
  const generatedTitles = Object.values(index.profile?.sheets ?? {})
    .filter((sheet) => sheet.schematic_uuid === schematicMeta?.uuid)
    .map((sheet) => sheet.title)
    .sort();
  const titleDiff = multisetDiff([...expectedTitles].sort(), generatedTitles);
  if (titleDiff.missing.length || titleDiff.extra.length) {
    fail(
      `sheet names: missing ${titleDiff.missing.join(", ") || "-"}; `
      + `unexpected ${titleDiff.extra.join(", ") || "-"}`,
    );
  }

  let pcbSummary = null;
  let schematicSummary = null;
  if (pcbMeta) {
    const pcbFile = join(projectDir, "pcb", `${pcbMeta.title}.epcb2`);
    if (!existsSync(pcbFile)) {
      fail(`generated PCB file missing: ${pcbFile}`);
    } else {
      const docs = parseDocFile(pcbFile);
      const main = docs.find((doc) => doc.head.docType === "PCB") || docs.at(-1);
      if (!main) {
        fail(`${pcbFile}: no PCB document found`);
      } else {
        const geometry = DRCP.pcbGeometry(pcbFile);
        const board = design.board;
        if (!geometry.outline) {
          fail("board outline: the generated PCB has no readable outline");
        } else {
          const outline = geometry.outline;
          if (
            !near(outline.x1, 0)
            || !near(outline.y1, 0)
            || !near(outline.x2, board.width)
            || !near(outline.y2, board.height)
          ) {
            fail(
              `board outline: design 0,0..${board.width},${board.height} `
              + `!= generated ${outline.x1},${outline.y1}..${outline.x2},${outline.y2}`,
            );
          }
        }

        const expectedLayers = [1, 2, ...Array.from(
          { length: Math.max(0, board.layers - 2) },
          (_, index) => 15 + index,
        )];
        const copperIds = new Set([
          1,
          2,
          ...Array.from({ length: 30 }, (_, index) => 15 + index),
        ]);
        const actualLayers = main.records
          .filter(({ head, body }) => (
            head.type === "LAYER"
            && body.use === true
            && copperIds.has(body.layerId)
          ))
          .map(({ body }) => body.layerId)
          .sort((left, right) => left - right);
        if (actualLayers.join(",") !== expectedLayers.join(",")) {
          fail(
            `copper layers: design ${expectedLayers.join(",")} `
            + `!= generated ${actualLayers.join(",") || "-"}`,
          );
        }

        const trackDiff = multisetDiff(
          designTracks(),
          geometry.tracks.map((track) => segmentKey(
            track.net,
            track.layer,
            track.width,
            track.x1,
            track.y1,
            track.x2,
            track.y2,
          )),
        );
        if (trackDiff.missing.length || trackDiff.extra.length) {
          fail(
            `PCB tracks: ${trackDiff.missing.length} design segment(s) missing, `
            + `${trackDiff.extra.length} generated segment(s) not in design.json`
            + (trackDiff.missing[0] ? `; example missing ${trackDiff.missing[0]}` : "")
            + (trackDiff.extra[0] ? `; example extra ${trackDiff.extra[0]}` : ""),
          );
        }

        const viaDiff = multisetDiff(
          designVias(),
          geometry.vias.map((via) => [
            via.net,
            numberKey(via.x),
            numberKey(via.y),
            numberKey(via.width),
            numberKey(via.hole),
          ].join("|")),
        );
        if (viaDiff.missing.length || viaDiff.extra.length) {
          fail(
            `PCB vias: ${viaDiff.missing.length} design via(s) missing, `
            + `${viaDiff.extra.length} generated via(s) not in design.json`,
          );
        }

        const expectedPlace = new Map(
          Object.entries(design.pcbSpec.place ?? {}).map(([ref, pose]) => [
            ref,
            [[Number(pose[0]), Number(pose[1]), normalizedAngle(pose[2])]],
          ]),
        );
        const actualPlace = componentPoses(main.records, "angle");
        pushPoseDifference("PCB placement", actualPlace, expectedPlace);

        pcbSummary = {
          layers: actualLayers.length,
          tracks: geometry.tracks.length,
          vias: geometry.vias.length,
        };
      }
    }
  }

  if (schematicMeta) {
    const sheetIndexByTitle = new Map(expectedTitles.map((title, index) => [title, index + 1]));
    const expectedPlaceBySheet = new Map();
    for (const part of design.parts) {
      const blockIndex = Number.isInteger(part.blockIndex)
        ? part.blockIndex
        : design.blocks.findIndex((block) => block.parts.includes(part.id));
      const sheet = design.blocks[blockIndex]?.sheet ?? 1;
      const pose = design.schSpec.place?.[part.id];
      if (!pose) continue;
      const ref = part.multiUnitBase || part.id;
      if (!expectedPlaceBySheet.has(sheet)) expectedPlaceBySheet.set(sheet, new Map());
      const map = expectedPlaceBySheet.get(sheet);
      if (!map.has(ref)) map.set(ref, []);
      map.get(ref).push([Number(pose[0]), Number(pose[1]), normalizedAngle(pose[2])]);
    }
    for (const poses of expectedPlaceBySheet.values()) {
      for (const list of poses.values()) {
        list.sort((left, right) => left[0] - right[0] || left[1] - right[1] || left[2] - right[2]);
      }
    }

    const expectedWiresBySheet = new Map();
    for (const wire of design.schSpec.wires ?? []) {
      const sheet = wire.sheet ?? 1;
      if (!expectedWiresBySheet.has(sheet)) expectedWiresBySheet.set(sheet, []);
      const list = expectedWiresBySheet.get(sheet);
      for (let i = 1; i < wire.points.length; i += 1) {
        const [x1, y1] = wire.points[i - 1];
        const [x2, y2] = wire.points[i];
        list.push(segmentKey(wire.net, "sch", 0, x1, y1, x2, y2));
      }
    }

    let printedWires = 0;
    for (const title of expectedTitles) {
      const sheet = sheetIndexByTitle.get(title);
      const sheetFile = join(projectDir, "sch", design.schematic, `${title}.esch2`);
      if (!existsSync(sheetFile)) {
        fail(`generated schematic sheet missing: ${sheetFile}`);
        continue;
      }
      const docs = parseDocFile(sheetFile);
      const main = docs.find((doc) => doc.head.docType === "SCH_PAGE") || docs.at(-1);
      if (!main) {
        fail(`${sheetFile}: no schematic page document found`);
        continue;
      }

      const actualPlace = componentPoses(main.records, "rotation");
      pushPoseDifference(
        `schematic placement (${title})`,
        actualPlace,
        expectedPlaceBySheet.get(sheet) ?? new Map(),
      );

      const netByWire = new Map();
      for (const { head, body } of main.records) {
        if (head.type === "ATTR" && body.parentId && body.key === "NET") {
          netByWire.set(body.parentId, String(body.value ?? ""));
        }
      }
      const actualWires = main.records
        .filter(({ head, body }) => head.type === "LINE" && body.lineGroup)
        .map(({ body }) => segmentKey(
          netByWire.get(body.lineGroup) ?? "",
          "sch",
          0,
          body.startX,
          body.startY,
          body.endX,
          body.endY,
        ));
      const wireDiff = multisetDiff(expectedWiresBySheet.get(sheet) ?? [], actualWires);
      if (wireDiff.missing.length || wireDiff.extra.length) {
        fail(
          `schematic wires (${title}): ${wireDiff.missing.length} design segment(s) missing, `
          + `${wireDiff.extra.length} generated segment(s) not in design.json`,
        );
      }
      printedWires += actualWires.length;
    }
    schematicSummary = {
      sheets: expectedTitles.length,
      wires: printedWires,
    };
  }

  report = {
    ok: errors.length === 0,
    project: projectDir,
    checks: {
      parts: design.parts.length,
      pcb: pcbSummary,
      schematic: schematicSummary,
    },
    errors,
  };
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
  report = {
    ok: false,
    project: projectDir,
    checks: null,
    errors,
  };
}

if (json) {
  console.log(JSON.stringify(report, null, 2));
} else if (report.ok) {
  console.log(
    `Design sync check passed: ${report.checks.parts} part(s), `
    + `${report.checks.schematic?.sheets ?? 0} schematic sheet(s), `
    + `${report.checks.pcb?.layers ?? 0} copper layers, `
    + `${report.checks.pcb?.tracks ?? 0} track segment(s), `
    + `${report.checks.pcb?.vias ?? 0} via(s).`,
  );
} else {
  console.error(`Design sync check failed with ${report.errors.length} issue(s):`);
  for (const error of report.errors) console.error(`  - ${error}`);
}

if (!report.ok) process.exit(1);
