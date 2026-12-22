import { createRequire } from "node:module";
import { existsSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

/**
 * Read-only .eprj3 analysis and guarded projection to design.json.
 * Unsupported features are collected and reported; nothing is dropped silently.
 */
const require = createRequire(import.meta.url);
const E = require("../../vendor/easyeda-eprj3-skill/scripts/lib/eprj3.js");
const { docsOf } = require(
  "../../vendor/easyeda-eprj3-skill/scripts/lib/checks.js",
);
const Netlist = require(
  "../../vendor/easyeda-eprj3-skill/scripts/lib/netlist.js",
);
const DRC = require(
  "../../vendor/easyeda-eprj3-skill/scripts/lib/drc.js",
);
const PcbPreamble = require(
  "../../vendor/easyeda-eprj3-skill/scripts/lib/pcb-preamble.js",
);

const SCH_RECORD_TYPES = new Set([
  "META",
  "ATTR",
  "COMPONENT",
  "RECT",
  "TEXT",
  "WIRE",
  "LINE",
]);
const PCB_RECORD_TYPES = new Set([
  "META",
  "PRIMITIVE",
  "CANVAS",
  "LAYER",
  "LAYER_PHYS",
  "ACTIVE_LAYER",
  "RULE_TEMPLATE",
  "RULE",
  "RULE_SELECTOR",
  "SILK_OPTS",
  "D3_ATTRIBUTE",
  "PREFERENCE",
  "PANELIZE",
  "NET",
  "POLY",
  "PAD_NET",
  "COMPONENT",
  "ATTR",
  "LINE",
  "VIA",
]);
const SCH_DOC_TYPES = new Set(["SYMBOL", "FOOTPRINT", "DEVICE", "SCH_PAGE"]);
const PCB_DOC_TYPES = new Set(["SYMBOL", "FOOTPRINT", "DEVICE", "PCB"]);
const COPPER_LAYER_IDS = new Set([
  1,
  2,
  ...Array.from({ length: 30 }, (_, index) => 15 + index),
]);

const DEFAULT_NATIVE_RULES = (() => {
  const lines = PcbPreamble.buildPcbPreamble({
    client: "",
    ms: 0,
    version: 0,
    uuid: "",
    title: "",
    board: "",
    outline: ["R", 0, 0, 0, 0, 0, 0],
  });
  const rules = new Map();
  for (const line of lines) {
    const record = E.parseRecord(line);
    if (
      record
      && (record.type === "RULE" || record.type === "RULE_TEMPLATE")
    ) {
      rules.set(record.id, JSON.stringify(record.body));
    }
  }
  return rules;
})();

function round(value, digits = 3) {
  const number = Number(value);
  if (!Number.isFinite(number)) return number;
  const factor = 10 ** digits;
  return Math.round(number * factor) / factor;
}

function normalizeAngle(value) {
  return round(((Number(value) || 0) % 360 + 360) % 360);
}

function nearly(left, right, tolerance = 0.01) {
  return Math.abs(Number(left) - Number(right)) <= tolerance;
}

function addIssue(issues, code, message, details = undefined) {
  issues.push(details === undefined ? { code, message } : { code, message, details });
}

function issueOnce(issues, code, message, details = undefined) {
  if (issues.some((item) => item.code === code && item.message === message)) return;
  addIssue(issues, code, message, details);
}

function metaOf(doc) {
  return doc.records.find((record) => record.type === "META")?.body ?? {};
}

function readDocs(file) {
  try {
    const docs = docsOf(file);
    let badLines = 0;
    const parsed = docs.map((doc) => {
      const records = [];
      for (const line of doc.lines.slice(1)) {
        const record = E.parseRecord(line);
        if (record) records.push(record);
        else badLines += 1;
      }
      return { ...doc, records };
    });
    return { docs: parsed, badLines };
  } catch (error) {
    return { docs: [], badLines: 0, error: error.message };
  }
}

function attrsByParent(records) {
  const map = new Map();
  for (const record of records) {
    if (record.type !== "ATTR" || !record.body?.parentId) continue;
    if (!map.has(record.body.parentId)) map.set(record.body.parentId, []);
    map.get(record.body.parentId).push(record);
  }
  return map;
}

function attrValue(attrs, key) {
  const body = attrs.find((attr) => attr.body?.key === key)?.body;
  return body?.value === undefined ? null : body.value;
}

function segmentKey(net, layer, width, x1, y1, x2, y2) {
  const a = [round(x1), round(y1)];
  const b = [round(x2), round(y2)];
  const [start, end] = JSON.stringify(a) <= JSON.stringify(b) ? [a, b] : [b, a];
  return JSON.stringify([String(net ?? ""), Number(layer) || 0, round(width), start, end]);
}

function multisetDiff(expected, actual) {
  const counts = new Map();
  for (const value of expected) counts.set(value, (counts.get(value) ?? 0) + 1);
  for (const value of actual) counts.set(value, (counts.get(value) ?? 0) - 1);
  return {
    missing: [...counts]
      .filter(([, count]) => count > 0)
      .flatMap(([key, count]) => Array(count).fill(key)),
    extra: [...counts]
      .filter(([, count]) => count < 0)
      .flatMap(([key, count]) => Array(-count).fill(key)),
  };
}

function sortObjectEntries(object) {
  return Object.fromEntries(
    Object.entries(object).sort(([left], [right]) => left.localeCompare(right)),
  );
}

function findTextAt(texts, used, x, y, fontSize) {
  return texts.find((text) => {
    if (used.has(text.id)) return false;
    const body = text.body || {};
    return (
      nearly(body.x, x)
      && nearly(body.y, y)
      && nearly(body.fontSize, fontSize)
    );
  });
}

function portKind(meta) {
  const title = String(meta?.title ?? "").toUpperCase();
  if (title.includes("PORT_IN") || title.endsWith("_IN")) return "IN";
  if (title.includes("PORT_OUT") || title.endsWith("_OUT")) return "OUT";
  if (title.includes("PORT_BI") || title.endsWith("_BI")) return "BI";
  return null;
}

function powerKind(meta) {
  const title = String(meta?.title ?? "");
  return /ground/i.test(title) ? "down" : "up";
}

function partValue(ref, attrs, deviceAttrs) {
  const explicit = attrValue(attrs, "Value");
  if (explicit !== null && explicit !== undefined && String(explicit).trim()) {
    return String(explicit).trim();
  }
  if (/^[RCL]\d+/i.test(ref)) {
    const value = deviceAttrs?.Value;
    if (value !== null && value !== undefined && String(value).trim()) {
      return String(value).trim();
    }
  }
  return null;
}

function validateNativeRules(records, issues) {
  const seen = new Set();
  for (const record of records) {
    if (record.type !== "RULE" && record.type !== "RULE_TEMPLATE") continue;
    seen.add(record.id);
    const expected = DEFAULT_NATIVE_RULES.get(record.id);
    if (!expected) {
      addIssue(
        issues,
        "UNSUPPORTED_RULE",
        `native rule "${record.id}" is not part of the default EasyEDA preamble`,
      );
    } else if (expected !== JSON.stringify(record.body)) {
      addIssue(
        issues,
        "CUSTOM_NATIVE_RULE",
        `native rule "${record.id}" was customized and cannot be represented in design.json`,
      );
    }
  }
  for (const id of DEFAULT_NATIVE_RULES.keys()) {
    if (!seen.has(id)) {
      addIssue(
        issues,
        "MISSING_NATIVE_RULE",
        `default native rule "${id}" is missing`,
      );
    }
  }
}

export function normalizeProjectDir(input) {
  if (!input) throw new Error("project path is required");
  let target = resolve(input);
  if (!existsSync(target)) {
    throw new Error(`project path does not exist: ${target}`);
  }
  if (statSync(target).isFile()) target = dirname(target);
  return target;
}

export function safeName(value) {
  const cleaned = String(value ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "project";
}

function emptyAnalysis(sourceDir) {
  return {
    ok: false,
    sourceDir,
    project: {
      name: basename(sourceDir),
      schematicName: null,
      pcbName: null,
      sheetNames: [],
    },
    model: {
      project: null,
      parts: [],
      schematic: { blocks: [], frames: [], wires: [], flags: [], ports: [] },
      pcb: null,
    },
    design: null,
    counts: {
      sheets: 0,
      parts: 0,
      blocks: 0,
      wires: 0,
      flags: 0,
      ports: 0,
      tracks: 0,
      vias: 0,
      layers: 0,
    },
    inferred: [],
    notRecovered: [
      "description",
      "meta",
      "expect",
      "parts[].polarity",
      "parts[].role",
      "custom schematic value and name overrides",
    ],
    unsupported: [],
  };
}

export function analyzeProject(inputDir) {
  let sourceDir;
  try {
    sourceDir = normalizeProjectDir(inputDir);
  } catch (error) {
    const result = emptyAnalysis(inputDir ?? "");
    addIssue(result.unsupported, "MISSING_PROJECT", error.message);
    return result;
  }

  const result = emptyAnalysis(sourceDir);
  const { unsupported, inferred } = result;

  let project;
  try {
    project = E.Project.load(sourceDir);
  } catch (error) {
    addIssue(unsupported, "INVALID_PROJECT", error.message);
    return result;
  }

  const profile = project.profile;
  const name = String(project.index?.name || project.name || basename(sourceDir)).trim();
  const schematics = Object.values(profile.schematics ?? {});
  const pcbs = Object.values(profile.pcbs ?? {});
  const boards = Object.values(profile.boards ?? {});
  const panels = Object.values(profile.panels ?? {});
  const blockSymbols = Object.values(profile.blockSymbols ?? {});

  result.project.name = name;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    addIssue(
      unsupported,
      "UNSAFE_PROJECT_NAME",
      `project name "${name}" contains characters that are unsafe for a hardware directory name`,
    );
  }
  result.model.project = {
    name,
    schematicName: schematics[0]?.name ?? null,
    pcbName: pcbs[0]?.title ?? null,
    sheetNames: [],
  };

  if (project.index?.cbb_project || blockSymbols.length > 0) {
    addIssue(
      unsupported,
      "REUSE_BLOCKS",
      "hierarchical or reusable CBB blocks are not represented in design.json",
    );
  }
  if (panels.length > 0) {
    addIssue(
      unsupported,
      "PANELS",
      "panelization data is not represented in design.json",
    );
  }
  if (boards.length > 1) {
    addIssue(
      unsupported,
      "MULTI_BOARD",
      `project contains ${boards.length} boards; design.json models one board`,
    );
  }
  if (schematics.length !== 1) {
    addIssue(
      unsupported,
      "MULTI_SCHEMATIC",
      `project contains ${schematics.length} schematic documents; design.json models one`,
    );
  }
  if (pcbs.length !== 1) {
    addIssue(
      unsupported,
      "MULTI_PCB",
      `project contains ${pcbs.length} PCB documents; design.json models one`,
    );
  }
  if (schematics.length !== 1 || pcbs.length !== 1) return result;

  const schematic = schematics[0];
  const pcb = pcbs[0];
  const sheetMetas = Object.values(profile.sheets ?? {})
    .filter((sheet) => sheet.schematic_uuid === schematic.uuid)
    .sort((left, right) => (
      (Number(left.zIndex) || 0) - (Number(right.zIndex) || 0)
      || String(left.title).localeCompare(String(right.title))
    ));

  if (sheetMetas.length === 0) {
    addIssue(unsupported, "NO_SHEETS", "schematic has no sheet documents");
    return result;
  }

  const sheets = sheetMetas.map((sheet, index) => ({
    title: String(sheet.title),
    ordinal: index + 1,
    file: project.sheetFile(sheet),
  }));
  const sheetNames = sheets.map((sheet) => sheet.title);
  if (new Set(sheetNames).size !== sheetNames.length) {
    addIssue(unsupported, "DUPLICATE_SHEET", "schematic sheet titles are not unique");
  }
  result.project.sheetNames = sheetNames;
  result.model.project.sheetNames = sheetNames;

  const parts = [];
  const partByRef = new Map();
  const wireSegments = [];
  const flags = [];
  const ports = [];
  const framedBlocks = [];
  const unframedBlocks = [];
  const powerMap = new Map();
  let unconnectedPins = 0;

  for (const sheet of sheets) {
    const sheetDocs = readDocs(sheet.file);
    if (sheetDocs.error) {
      addIssue(
        unsupported,
        "SCH_READ_FAILED",
        `${sheet.title}: unable to read schematic file: ${sheetDocs.error}`,
      );
      continue;
    }
    const { docs, badLines } = sheetDocs;
    if (badLines > 0) {
      addIssue(
        unsupported,
        "BAD_RECORD",
        `${sheet.title}: ${badLines} record line(s) could not be parsed`,
      );
    }
    for (const doc of docs) {
      if (!SCH_DOC_TYPES.has(doc.docType)) {
        addIssue(
          unsupported,
          "UNSUPPORTED_SCHEMATIC_DOC",
          `${sheet.title}: document type "${doc.docType}" is not supported`,
        );
      }
    }
    const mainDocs = docs.filter((doc) => doc.docType === "SCH_PAGE");
    if (mainDocs.length !== 1) {
      addIssue(
        unsupported,
        "SCH_PAGE_COUNT",
        `${sheet.title}: expected one SCH_PAGE document, found ${mainDocs.length}`,
      );
      continue;
    }
    const main = mainDocs[0];
    const records = main.records;
    for (const record of records) {
      if (!SCH_RECORD_TYPES.has(record.type)) {
        issueOnce(
          unsupported,
          "UNSUPPORTED_SCHEMATIC_RECORD",
          `${sheet.title}: record type "${record.type}" is not supported`,
        );
      }
    }

    const symbolByUuid = new Map(
      docs.filter((doc) => doc.docType === "SYMBOL")
        .map((doc) => [doc.uuid, doc]),
    );
    const deviceByUuid = new Map(
      docs.filter((doc) => doc.docType === "DEVICE")
        .map((doc) => [doc.uuid, doc]),
    );
    for (const doc of symbolByUuid.values()) {
      const docType = Number(metaOf(doc).docType);
      if (docType && ![2, 18, 19, 20].includes(docType)) {
        addIssue(
          unsupported,
          "UNSUPPORTED_SYMBOL",
          `${sheet.title}: symbol "${metaOf(doc).title ?? doc.uuid}" has docType ${docType}`,
        );
      }
    }

    const attrs = attrsByParent(records);
    const rects = records.filter((record) => record.type === "RECT");
    const texts = records.filter((record) => record.type === "TEXT");
    const usedTexts = new Set();
    const frames = [];
    for (const rect of rects) {
      const body = rect.body || {};
      if (
        ![
          body.dotX1,
          body.dotY1,
          body.dotX2,
          body.dotY2,
        ].every(Number.isFinite)
        || Number(body.dotX1) >= Number(body.dotX2)
        || Number(body.dotY1) >= Number(body.dotY2)
        || (body.rotation !== undefined && !nearly(body.rotation, 0))
        || Number(body.radiusX || 0) !== 0
        || Number(body.radiusY || 0) !== 0
        || (body.fillStyle && body.fillStyle !== "NONE")
      ) {
        addIssue(
          unsupported,
          "UNSUPPORTED_SHEET_RECT",
          `${sheet.title}: non-simple sheet rectangle cannot be represented as a block frame`,
        );
        continue;
      }
      const x1 = round(body.dotX1);
      const y1 = round(body.dotY1);
      const x2 = round(body.dotX2);
      const y2 = round(body.dotY2);
      const titleText = findTextAt(texts, usedTexts, x1 + 10, y2 - 20, 14);
      if (!titleText || !String(titleText.body?.value ?? "").trim()) {
        addIssue(
          unsupported,
          "UNMATCHED_FRAME",
          `${sheet.title}: rectangle at ${x1},${y1}..${x2},${y2} has no matching block title`,
        );
        continue;
      }
      usedTexts.add(titleText.id);
      const descText = findTextAt(texts, usedTexts, x1 + 10, y2 - 40, 9);
      if (descText) usedTexts.add(descText.id);
      frames.push({
        sheet,
        x1,
        y1,
        x2,
        y2,
        title: String(titleText.body?.value ?? "").trim(),
        desc: descText ? String(descText.body?.value ?? "").trim() : "",
      });
    }
    for (const text of texts) {
      if (!usedTexts.has(text.id)) {
        addIssue(
          unsupported,
          "UNSUPPORTED_TEXT",
          `${sheet.title}: text annotation "${String(text.body?.value ?? "").slice(0, 40)}" is not a block title or description`,
        );
      }
    }
    frames.sort((left, right) => (
      left.x1 - right.x1
      || left.y1 - right.y1
      || left.title.localeCompare(right.title)
    ));

    let netlist;
    try {
      netlist = Netlist.sheetNetlist(sheet.file);
    } catch (error) {
      addIssue(
        unsupported,
        "NETLIST_FAILED",
        `${sheet.title}: unable to recover sheet netlist: ${error.message}`,
      );
      continue;
    }
    const pinNet = new Map();
    for (const net of netlist.nets) {
      for (const pin of net.pins) {
        const key = `${pin.ref}\0${pin.num}`;
        if (pinNet.has(key) && pinNet.get(key) !== net.name) {
          addIssue(
            unsupported,
            "CONFLICTING_PIN_NET",
            `${sheet.title}: pin ${pin.ref}.${pin.num} appears on multiple nets`,
          );
        }
        pinNet.set(key, net.name);
      }
    }

    const sheetParts = [];
    let frameComponents = 0;
    for (const component of records.filter((record) => record.type === "COMPONENT")) {
      const body = component.body || {};
      const ownAttrs = attrs.get(component.id) ?? [];
      const ref = attrValue(ownAttrs, "Designator");
      const globalNet = attrValue(ownAttrs, "Global Net Name");
      const symbolId = attrValue(ownAttrs, "Symbol");
      const symbolDoc = symbolId ? symbolByUuid.get(symbolId) : null;
      const symbolMeta = symbolDoc ? metaOf(symbolDoc) : null;
      const x = round(body.x);
      const y = round(body.y);
      const rotation = normalizeAngle(body.rotation);

      if (ref && String(ref).trim() && String(ref).trim() !== "?") {
        if (Number(symbolMeta?.docType) && Number(symbolMeta.docType) !== 2) {
          addIssue(
            unsupported,
            "UNSUPPORTED_COMPONENT_SYMBOL",
            `${sheet.title}: part ${ref} uses symbol docType ${symbolMeta.docType}`,
          );
          continue;
        }
        const deviceId = attrValue(ownAttrs, "Device");
        const deviceDoc = deviceId ? deviceByUuid.get(deviceId) : null;
        const deviceMeta = deviceDoc ? metaOf(deviceDoc) : null;
        const deviceAttrs = deviceMeta?.attributes ?? {};
        let ic = String(deviceMeta?.title ?? "").trim();
        if (!ic && body.attrs?.DeviceName) {
          try {
            ic = String(JSON.parse(body.attrs.DeviceName)?.name ?? "").trim();
          } catch {
            // Keep the empty value and report the part as unsupported below.
          }
        }
        const lcsc = String(deviceAttrs["Supplier Part"] ?? "").trim();
        if (!ic || !/^C\d+$/i.test(lcsc)) {
          addIssue(
            unsupported,
            "UNSUPPORTED_LIBRARY_PART",
            `${sheet.title}: part ${ref} is not a resolved system-library device with an LCSC part number`,
          );
          continue;
        }
        if (partByRef.has(ref)) {
          addIssue(
            unsupported,
            "DUPLICATE_PART",
            `${sheet.title}: part ${ref} appears more than once; multi-unit or split parts are not supported`,
          );
          continue;
        }

        const netlistComponents = netlist.components.filter(
          (entry) => entry.ref === ref,
        );
        if (netlistComponents.length !== 1) {
          addIssue(
            unsupported,
            "PART_NETLIST",
            `${sheet.title}: part ${ref} has ${netlistComponents.length} resolved symbol instances`,
          );
          continue;
        }
        const pins = {};
        for (const pin of netlistComponents[0].pins) {
          const pinNumber = String(pin.num);
          const net = pinNet.get(`${ref}\0${pinNumber}`);
          if (net === undefined) unconnectedPins += 1;
          pins[pinNumber] = net ?? "NC";
        }
        const ownValue = partValue(ref, ownAttrs, deviceAttrs);
        const part = {
          id: String(ref),
          ic,
          lcsc,
          ...(ownValue ? { value: ownValue } : {}),
          pins: sortObjectEntries(pins),
          sheet: sheet.title,
          schPlace: [x, y, rotation],
          pcbPlace: null,
        };
        partByRef.set(part.id, part);
        sheetParts.push(part);
        parts.push(part);
        continue;
      }

      if (
        !globalNet
        && symbolDoc
        && /^Drawing-Symbol/i.test(String(symbolMeta?.title ?? ""))
      ) {
        frameComponents += 1;
        continue;
      }

      if (globalNet && Number(symbolMeta?.docType) === 18) {
        const net = String(globalNet);
        const flag = {
          net,
          sheet: sheet.title,
          at: [x, y],
          kind: powerKind(symbolMeta),
        };
        flags.push(flag);
        const existing = powerMap.get(net);
        if (existing && existing !== flag.kind) {
          addIssue(
            unsupported,
            "CONFLICTING_POWER",
            `${sheet.title}: power net ${net} has both up and down flags`,
          );
        } else {
          powerMap.set(net, flag.kind);
        }
        continue;
      }
      if (globalNet && Number(symbolMeta?.docType) === 19) {
        const kind = portKind(symbolMeta);
        if (!kind) {
          addIssue(
            unsupported,
            "UNKNOWN_PORT",
            `${sheet.title}: net port ${globalNet} has unsupported symbol "${symbolMeta?.title ?? "?"}"`,
          );
          continue;
        }
        ports.push({
          net: String(globalNet),
          sheet: sheet.title,
          at: [x, y],
          kind,
        });
        continue;
      }
      addIssue(
        unsupported,
        "UNKNOWN_COMPONENT",
        `${sheet.title}: component ${component.id} could not be classified`,
      );
    }

    if (frameComponents !== 1) {
      addIssue(
        unsupported,
        "SHEET_FRAME",
        `${sheet.title}: expected one drawing-frame component, found ${frameComponents}`,
      );
    }

    const frameBlocks = frames.map((frame) => ({
      title: frame.title,
      desc: frame.desc,
      sheetTitle: sheet.title,
      frame: [frame.x1, frame.y1, frame.x2, frame.y2],
      parts: [],
    }));
    const outside = [];
    for (const part of sheetParts) {
      const [px, py] = part.schPlace;
      const containing = frameBlocks
        .map((block, index) => ({ block, index }))
        .filter(({ block }) => (
          px >= block.frame[0]
          && px <= block.frame[2]
          && py >= block.frame[1]
          && py <= block.frame[3]
        ));
      if (containing.length > 1) {
        addIssue(
          unsupported,
          "OVERLAPPING_BLOCKS",
          `${sheet.title}: part ${part.id} lies inside multiple block frames`,
        );
      } else if (containing.length === 1) {
        containing[0].block.parts.push(part.id);
      } else {
        outside.push(part.id);
      }
    }
    for (const block of frameBlocks) {
      if (block.parts.length === 0) {
        addIssue(
          unsupported,
          "EMPTY_BLOCK",
          `${sheet.title}: block "${block.title}" contains no parts`,
        );
      }
      framedBlocks.push(block);
    }
    if (outside.length > 0) {
      unframedBlocks.push({
        title: sheet.title,
        desc: "",
        sheetTitle: sheet.title,
        frame: null,
        parts: outside,
        inferred: true,
      });
    }

    const wireRecords = records.filter((record) => record.type === "WIRE");
    const lineRecords = records.filter((record) => record.type === "LINE");
    const usedLines = new Set();
    for (const wire of wireRecords) {
      const lines = lineRecords.filter(
        (line) => line.body?.lineGroup === wire.id,
      );
      if (lines.length === 0) {
        addIssue(
          unsupported,
          "EMPTY_WIRE",
          `${sheet.title}: wire ${wire.id} has no line geometry`,
        );
        continue;
      }
      const netAttr = (attrs.get(wire.id) ?? [])
        .find((attr) => attr.body?.key === "NET");
      const net = String(netAttr?.body?.value ?? "").trim();
      if (!net) {
        addIssue(
          unsupported,
          "UNNAMED_WIRE",
          `${sheet.title}: wire ${wire.id} has no net name`,
        );
        continue;
      }
      const label = netAttr ? netAttr.body?.valueVisible !== false : true;
      lines.forEach((line, index) => {
        usedLines.add(line.id);
        const body = line.body || {};
        wireSegments.push({
          net,
          sheet: sheet.title,
          label: index === lines.length - 1 ? label : false,
          x1: round(body.startX),
          y1: round(body.startY),
          x2: round(body.endX),
          y2: round(body.endY),
        });
      });
    }
    for (const line of lineRecords) {
      if (!usedLines.has(line.id)) {
        addIssue(
          unsupported,
          "UNSUPPORTED_LINE",
          `${sheet.title}: schematic line ${line.id} is not part of a wire`,
        );
      }
    }
  }

  if (parts.length === 0) {
    addIssue(unsupported, "NO_PARTS", "project contains no resolved parts");
  }
  if (unconnectedPins > 0) {
    inferred.push({
      field: "parts[].pins",
      detail: `${unconnectedPins} unconnected schematic pin(s) were recorded as NC`,
    });
  }
  if (powerMap.size > 0) {
    inferred.push({
      field: "powers",
      detail: "power rail directions were inferred from power-symbol types",
    });
  }
  if (framedBlocks.length > 0 || unframedBlocks.length > 0) {
    inferred.push({
      field: "blocks",
      detail: "functional blocks were inferred from sheet frames and part positions",
    });
  }

  const pcbFile = project.pcbFile(pcb);
  const pcbDocsResult = readDocs(pcbFile);
  if (pcbDocsResult.error) {
    addIssue(
      unsupported,
      "PCB_READ_FAILED",
      `${pcb.title}: unable to read PCB file: ${pcbDocsResult.error}`,
    );
  }
  if (pcbDocsResult.badLines > 0) {
    addIssue(
      unsupported,
      "BAD_PCB_RECORD",
      `${pcb.title}: ${pcbDocsResult.badLines} PCB record line(s) could not be parsed`,
    );
  }
  for (const doc of pcbDocsResult.docs) {
    if (!PCB_DOC_TYPES.has(doc.docType)) {
      addIssue(
        unsupported,
        "UNSUPPORTED_PCB_DOC",
        `${pcb.title}: document type "${doc.docType}" is not supported`,
      );
    }
  }
  const pcbMainDocs = pcbDocsResult.docs.filter((doc) => doc.docType === "PCB");
  if (pcbMainDocs.length !== 1) {
    addIssue(
      unsupported,
      "PCB_DOC_COUNT",
      `${pcb.title}: expected one PCB document, found ${pcbMainDocs.length}`,
    );
  }

  let pcbModel = null;
  if (pcbMainDocs.length === 1) {
    const pcbMain = pcbMainDocs[0];
    const pcbRecords = pcbMain.records;
    for (const record of pcbRecords) {
      if (!PCB_RECORD_TYPES.has(record.type)) {
        issueOnce(
          unsupported,
          "UNSUPPORTED_PCB_RECORD",
          `${pcb.title}: record type "${record.type}" is not supported`,
        );
      }
    }
    validateNativeRules(pcbRecords, unsupported);

    const pcbAttrs = attrsByParent(pcbRecords);
    const pcbComponents = pcbRecords.filter(
      (record) => record.type === "COMPONENT",
    );
    const pcbPlace = {};
    for (const component of pcbComponents) {
      const body = component.body || {};
      const ownAttrs = pcbAttrs.get(component.id) ?? [];
      const ref = attrValue(ownAttrs, "Designator");
      if (!ref || String(ref) === "?") {
        addIssue(
          unsupported,
          "UNLABELED_PCB_COMPONENT",
          `${pcb.title}: PCB component ${component.id} has no designator`,
        );
        continue;
      }
      if (Number(body.layerId) !== 1) {
        addIssue(
          unsupported,
          "BOTTOM_SIDE",
          `${pcb.title}: part ${ref} is not on the top layer (layerId ${body.layerId})`,
        );
      }
      if (body.pinSwap) {
        addIssue(
          unsupported,
          "PIN_SWAP",
          `${pcb.title}: part ${ref} uses pin swapping, which design.json does not model`,
        );
      }
      if (pcbPlace[ref]) {
        addIssue(
          unsupported,
          "DUPLICATE_PCB_PART",
          `${pcb.title}: part ${ref} has more than one PCB placement`,
        );
      }
      pcbPlace[String(ref)] = [
        round(body.x),
        round(body.y),
        normalizeAngle(body.angle ?? body.rotation ?? 0),
      ];
    }
    for (const part of parts) {
      if (!pcbPlace[part.id]) {
        addIssue(
          unsupported,
          "MISSING_PCB_PART",
          `${pcb.title}: part ${part.id} has no PCB footprint`,
        );
      }
    }
    for (const ref of Object.keys(pcbPlace)) {
      if (!partByRef.has(ref)) {
        addIssue(
          unsupported,
          "EXTRA_PCB_PART",
          `${pcb.title}: footprint ${ref} has no schematic part`,
        );
      }
    }

    let geometry;
    try {
      geometry = DRC.pcbGeometry(pcbFile);
    } catch (error) {
      addIssue(
        unsupported,
        "PCB_GEOMETRY_FAILED",
        `${pcb.title}: unable to read PCB geometry: ${error.message}`,
      );
      geometry = null;
    }

    if (geometry) {
      if (geometry.pours.length > 0 || geometry.regions.length > 0) {
        addIssue(
          unsupported,
          "COPPER_POURS",
          `${pcb.title}: copper pours, fills, or regions are not represented in design.json`,
        );
      }
      if (geometry.strings.length > 0) {
        addIssue(
          unsupported,
          "PCB_TEXT",
          `${pcb.title}: page-level PCB text is not represented in design.json`,
        );
      }
      const lineRecords = pcbRecords.filter((record) => record.type === "LINE");
      if (lineRecords.length !== geometry.tracks.length) {
        addIssue(
          unsupported,
          "NON_TRACK_LINES",
          `${pcb.title}: ${lineRecords.length - geometry.tracks.length} PCB line(s) are not routed copper`,
        );
      }
      const viaRecords = pcbRecords.filter((record) => record.type === "VIA");
      if (viaRecords.length !== geometry.vias.length) {
        addIssue(
          unsupported,
          "UNSUPPORTED_VIAS",
          `${pcb.title}: via records do not map one-to-one to geometry`,
        );
      }
      for (const via of viaRecords) {
        if (via.body?.viaType !== "NORMAL") {
          addIssue(
            unsupported,
            "BLIND_VIA",
            `${pcb.title}: via ${via.id} has type "${via.body?.viaType ?? ""}"`,
          );
        }
      }
      const polyRecords = pcbRecords.filter((record) => record.type === "POLY");
      for (const poly of polyRecords) {
        if (poly.body?.polyType !== "BOARD_OUTLINE") {
          addIssue(
            unsupported,
            "PCB_POLY",
            `${pcb.title}: polygon ${poly.id} is not a board outline`,
          );
        }
      }
      if (
        polyRecords.length !== 1
        || polyRecords[0]?.body?.polyType !== "BOARD_OUTLINE"
      ) {
        addIssue(
          unsupported,
          "PCB_OUTLINE_COUNT",
          `${pcb.title}: expected one BOARD_OUTLINE polygon, found ${polyRecords.length} polygon(s)`,
        );
      }
      if (
        !geometry.outline
        || !(geometry.outline.x2 > geometry.outline.x1)
        || !(geometry.outline.y2 > geometry.outline.y1)
      ) {
        addIssue(
          unsupported,
          "BOARD_OUTLINE",
          `${pcb.title}: board outline is missing or invalid`,
        );
      } else if (
        !nearly(geometry.outline.x1, 0)
        || !nearly(geometry.outline.y1, 0)
      ) {
        addIssue(
          unsupported,
          "BOARD_ORIGIN",
          `${pcb.title}: board outline must start at 0,0 to be represented by design.json`,
        );
      }
      const outlinePoints = geometry.outlinePts || [];
      const outlineWidth = geometry.outline
        ? round(geometry.outline.x2 - geometry.outline.x1)
        : null;
      const outlineHeight = geometry.outline
        ? round(geometry.outline.y2 - geometry.outline.y1)
        : null;
      const pointKeys = new Set(
        outlinePoints.map((point) => `${round(point.x)},${round(point.y)}`),
      );
      const expectedKeys = new Set(
        outlineWidth !== null && outlineHeight !== null
          ? [
              "0,0",
              `${outlineWidth},0`,
              `${outlineWidth},${outlineHeight}`,
              `0,${outlineHeight}`,
            ]
          : [],
      );
      if (
        outlinePoints.length !== 4
        || pointKeys.size !== 4
        || [...expectedKeys].some((key) => !pointKeys.has(key))
      ) {
        addIssue(
          unsupported,
          "BOARD_SHAPE",
          `${pcb.title}: board outline must be an axis-aligned rectangle from 0,0`,
        );
      }

      const layerIds = pcbRecords
        .filter((record) => (
          record.type === "LAYER"
          && record.body?.use === true
          && COPPER_LAYER_IDS.has(Number(record.body?.layerId))
        ))
        .map((record) => Number(record.body.layerId))
        .sort((left, right) => left - right);
      const expectedLayers = [
        1,
        2,
        ...Array.from(
          { length: Math.max(0, layerIds.length - 2) },
          (_, index) => 15 + index,
        ),
      ];
      if (
        layerIds.length < 2
        || JSON.stringify(layerIds) !== JSON.stringify(expectedLayers)
      ) {
        addIssue(
          unsupported,
          "LAYER_STACK",
          `${pcb.title}: enabled copper layers [${layerIds.join(", ")}] do not match a supported stack`,
        );
      }

      const tracks = geometry.tracks.map((track) => {
        if (!track.net) {
          addIssue(
            unsupported,
            "UNNAMED_TRACK",
            `${pcb.title}: copper track on layer ${track.layer} has no net`,
          );
        }
        if (!COPPER_LAYER_IDS.has(Number(track.layer))) {
          addIssue(
            unsupported,
            "TRACK_LAYER",
            `${pcb.title}: track uses non-copper layer ${track.layer}`,
          );
        }
        return {
          net: String(track.net ?? ""),
          layer: Number(track.layer),
          width: round(track.width),
          points: [
            [round(track.x1), round(track.y1)],
            [round(track.x2), round(track.y2)],
          ],
        };
      });
      const vias = viaRecords.map((via) => {
        const body = via.body || {};
        if (!body.netName) {
          addIssue(
            unsupported,
            "UNNAMED_VIA",
            `${pcb.title}: via ${via.id} has no net`,
          );
        }
        return {
          net: String(body.netName ?? ""),
          at: [round(body.centerX), round(body.centerY)],
          diameter: round(body.viaDiameter),
          drill: round(body.holeDiameter),
        };
      });

      const observedMinWidth = tracks.length > 0
        ? Math.min(...tracks.map((track) => Number(track.width)))
        : null;
      const rules = {
        clearance: DRC.DEFAULTS.clearance,
        trackWidth: observedMinWidth === null
          ? DRC.DEFAULTS.minTrack
          : Math.min(DRC.DEFAULTS.minTrack, observedMinWidth),
        edgeClearance: DRC.DEFAULTS.edge,
        minDrill: DRC.DEFAULTS.minDrill,
        minRing: DRC.DEFAULTS.minRing,
        minAngle: DRC.DEFAULTS.minAngle,
      };
      inferred.push({
        field: "pcb.rules",
        detail: "native EasyEDA rules are separate from design.json; official DRC defaults and the narrowest observed track width were used",
      });

      const board = geometry.outline
        ? {
            width: round(geometry.outline.x2 - geometry.outline.x1),
            height: round(geometry.outline.y2 - geometry.outline.y1),
            layers: layerIds.length,
          }
        : null;
      const mode = tracks.length > 0 || vias.length > 0 ? "routed" : "placed-only";

      pcbModel = {
        board,
        mode,
        rules,
        place: pcbPlace,
        tracks,
        vias,
        outline: geometry.outline,
        pours: geometry.pours.length,
        regions: geometry.regions.length,
        strings: geometry.strings.length,
      };
    }
  }

  const allBlocks = [...framedBlocks, ...unframedBlocks];
  const frames = {};
  framedBlocks.forEach((block, index) => {
    frames[String(index + 1)] = block.frame;
  });

  for (const part of parts) {
    if (pcbModel) part.pcbPlace = pcbModel.place[part.id] ?? null;
  }

  const sheetIndex = new Map(sheetNames.map((title, index) => [title, index + 1]));
  const blocksForDesign = allBlocks.map((block) => ({
    title: block.title,
    ...(block.desc ? { desc: block.desc } : {}),
    sheet: sheetIndex.get(block.sheetTitle),
    parts: block.parts,
  }));
  const blocksForModel = allBlocks.map((block) => ({
    title: block.title,
    desc: block.desc || "",
    sheet: sheetIndex.get(block.sheetTitle),
    sheetTitle: block.sheetTitle,
    parts: block.parts,
    frame: block.frame ?? null,
  }));
  const place = {};
  for (const part of parts) place[part.id] = part.schPlace;
  const wires = wireSegments.map((wire) => ({
    net: wire.net,
    sheet: sheetIndex.get(wire.sheet),
    label: wire.label,
    points: [[wire.x1, wire.y1], [wire.x2, wire.y2]],
  }));
  const flagsForDesign = flags.map((flag) => ({
    net: flag.net,
    sheet: sheetIndex.get(flag.sheet),
    at: flag.at,
    kind: flag.kind,
  }));
  const portsForDesign = ports.map((port) => ({
    net: port.net,
    sheet: sheetIndex.get(port.sheet),
    at: port.at,
    kind: port.kind,
  }));

  result.counts = {
    sheets: sheets.length,
    parts: parts.length,
    blocks: blocksForDesign.length,
    wires: wireSegments.length,
    flags: flagsForDesign.length,
    ports: portsForDesign.length,
    tracks: pcbModel?.tracks.length ?? 0,
    vias: pcbModel?.vias.length ?? 0,
    layers: pcbModel?.board?.layers ?? 0,
  };

  result.model = {
    project: {
      name,
      schematicName: schematic.name,
      pcbName: pcb.title,
      sheetNames,
    },
    parts: parts.map((part) => ({
      id: part.id,
      ic: part.ic,
      lcsc: part.lcsc,
      ...(part.value ? { value: part.value } : {}),
      pins: part.pins,
      sheet: part.sheet,
      schematicPlacement: part.schPlace,
      pcbPlacement: part.pcbPlace,
    })),
    schematic: {
      blocks: blocksForModel,
      frames,
      wires: wireSegments,
      flags,
      ports,
    },
    pcb: pcbModel,
  };

  const design = pcbModel && pcbModel.board
    ? {
        name,
        sheets: sheets.length,
        sheetNames,
        sheet: {
          schematic: schematic.name,
          name: sheetNames[0],
        },
        pcbName: pcb.title,
        parts: parts.map((part) => ({
          id: part.id,
          ic: part.ic,
          lcsc: part.lcsc,
          ...(part.value ? { value: part.value } : {}),
          pins: part.pins,
        })),
        blocks: blocksForDesign,
        powers: Object.fromEntries(powerMap),
        sch: {
          place,
          ...(Object.keys(frames).length > 0 ? { frames } : {}),
          wires,
          flags: flagsForDesign,
          ports: portsForDesign,
        },
        board: pcbModel.board,
        pcb: {
          mode: pcbModel.mode,
          rules: pcbModel.rules,
          place: pcbModel.place,
          tracks: pcbModel.tracks,
          vias: pcbModel.vias,
        },
      }
    : null;

  result.design = unsupported.length === 0 ? design : null;
  result.ok = unsupported.length === 0;
  return result;
}

function partKey(part) {
  return JSON.stringify({
    id: part.id,
    ic: part.ic ?? "",
    lcsc: part.lcsc ?? "",
    pins: Object.entries(part.pins ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  });
}

function multisetFromList(values) {
  return values.map((value) => (
    typeof value === "string" ? value : JSON.stringify(value)
  ));
}

function compareMultiset(label, left, right, differences) {
  const diff = multisetDiff(multisetFromList(left), multisetFromList(right));
  if (diff.missing.length) {
    differences.push({
      category: label,
      message: `missing ${diff.missing.length}: ${diff.missing.slice(0, 3).join("; ")}`,
    });
  }
  if (diff.extra.length) {
    differences.push({
      category: label,
      message: `extra ${diff.extra.length}: ${diff.extra.slice(0, 3).join("; ")}`,
    });
  }
}

function comparePlaceMap(label, left, right, differences) {
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const a = left[key];
    const b = right[key];
    if (!a || !b) {
      differences.push({
        category: label,
        message: `${key}: ${a ? "missing from rebuilt project" : "only in rebuilt project"}`,
      });
      continue;
    }
    if (
      !nearly(a[0], b[0])
      || !nearly(a[1], b[1])
      || !nearly(a[2], b[2])
    ) {
      differences.push({
        category: label,
        message: `${key}: source ${JSON.stringify(a)} != rebuilt ${JSON.stringify(b)}`,
      });
    }
  }
}

export function compareProjectModels(source, generated) {
  const differences = [];
  for (const item of source.unsupported ?? []) {
    differences.push({
      category: "source capability",
      message: `${item.code}: ${item.message}`,
    });
  }
  for (const item of generated.unsupported ?? []) {
    differences.push({
      category: "rebuilt capability",
      message: `${item.code}: ${item.message}`,
    });
  }

  const left = source.model;
  const right = generated.model;
  if (!left.project || !right.project) {
    differences.push({
      category: "model",
      message: "one of the projects could not be modeled",
    });
    return { ok: false, differences, counts: source.counts };
  }

  compareMultiset(
    "sheet names",
    [...left.project.sheetNames].sort(),
    [...right.project.sheetNames].sort(),
    differences,
  );
  compareMultiset(
    "parts",
    left.parts.map(partKey).sort(),
    right.parts.map(partKey).sort(),
    differences,
  );

  const sourceSchematic = Object.fromEntries(
    left.parts.map((part) => [`${part.sheet}/${part.id}`, part.schematicPlacement]),
  );
  const rebuiltSchematic = Object.fromEntries(
    right.parts.map((part) => [`${part.sheet}/${part.id}`, part.schematicPlacement]),
  );
  comparePlaceMap(
    "schematic placement",
    sourceSchematic,
    rebuiltSchematic,
    differences,
  );

  const sourcePcb = Object.fromEntries(
    left.parts.map((part) => [part.id, part.pcbPlacement]),
  );
  const rebuiltPcb = Object.fromEntries(
    right.parts.map((part) => [part.id, part.pcbPlacement]),
  );
  comparePlaceMap("PCB placement", sourcePcb, rebuiltPcb, differences);

  const wireList = (model) => model.schematic.wires.map((wire) => (
    segmentKey(wire.net, "sch", 0, wire.x1, wire.y1, wire.x2, wire.y2)
    + `|${wire.sheet}`
  )).sort();
  compareMultiset(
    "schematic wire segments",
    wireList(left),
    wireList(right),
    differences,
  );

  for (const key of ["flags", "ports"]) {
    const fingerprint = (model) => model.schematic[key]
      .map((item) => JSON.stringify([
        item.sheet,
        item.net,
        item.kind,
        round(item.at[0]),
        round(item.at[1]),
      ]))
      .sort();
    compareMultiset(
      `schematic ${key}`,
      fingerprint(left),
      fingerprint(right),
      differences,
    );
  }

  const blockFingerprint = (model) => model.schematic.blocks
    .map((block) => JSON.stringify({
      sheet: block.sheetTitle ?? block.sheet,
      title: block.title,
      desc: block.desc ?? "",
      parts: [...block.parts].sort(),
      frame: block.frame ?? null,
    }))
    .sort();
  compareMultiset(
    "blocks and frames",
    blockFingerprint(left),
    blockFingerprint(right),
    differences,
  );

  if (left.pcb && right.pcb) {
    for (const field of ["width", "height", "layers"]) {
      if (!nearly(left.pcb.board?.[field], right.pcb.board?.[field])) {
        differences.push({
          category: "board",
          message: `${field}: source ${left.pcb.board?.[field]} != rebuilt ${right.pcb.board?.[field]}`,
        });
      }
    }
    if (left.pcb.mode !== right.pcb.mode) {
      differences.push({
        category: "PCB mode",
        message: `source ${left.pcb.mode} != rebuilt ${right.pcb.mode}`,
      });
    }
    const trackFingerprint = (model) => model.pcb.tracks
      .map((track) => segmentKey(
        track.net,
        track.layer,
        track.width,
        track.points[0][0],
        track.points[0][1],
        track.points[1][0],
        track.points[1][1],
      ))
      .sort();
    compareMultiset(
      "PCB tracks",
      trackFingerprint(left),
      trackFingerprint(right),
      differences,
    );
    const viaFingerprint = (model) => model.pcb.vias
      .map((via) => JSON.stringify([
        via.net,
        round(via.at[0]),
        round(via.at[1]),
        round(via.diameter),
        round(via.drill),
      ]))
      .sort();
    compareMultiset(
      "PCB vias",
      viaFingerprint(left),
      viaFingerprint(right),
      differences,
    );
  } else {
    differences.push({
      category: "PCB",
      message: "one of the projects has no usable PCB model",
    });
  }

  return {
    ok: differences.length === 0,
    differences: differences.slice(0, 60),
    totalDifferences: differences.length,
    counts: source.counts,
  };
}

export function renderImportReport(analysis) {
  const status = analysis.ok ? "supported" : "needs attention";
  const lines = [
    "# EasyEDA project import report",
    "",
    `Source: \`${analysis.sourceDir}\``,
    `Project: \`${analysis.project.name}\``,
    `Status: **${status}**`,
    "",
    "## Summary",
    "",
    "| Item | Count |",
    "| --- | --- |",
    `| Sheets | ${analysis.counts.sheets} |`,
    `| Parts | ${analysis.counts.parts} |`,
    `| Blocks | ${analysis.counts.blocks} |`,
    `| Schematic wire segments | ${analysis.counts.wires} |`,
    `| Power flags | ${analysis.counts.flags} |`,
    `| Net ports | ${analysis.counts.ports} |`,
    `| PCB tracks | ${analysis.counts.tracks} |`,
    `| Vias | ${analysis.counts.vias} |`,
    `| Copper layers | ${analysis.counts.layers} |`,
    "",
  ];

  if (analysis.inferred.length) {
    lines.push("## Inferred data", "");
    for (const item of analysis.inferred) {
      lines.push(`- \`${item.field}\`: ${item.detail}`);
    }
    lines.push("");
  }

  if (analysis.notRecovered.length) {
    lines.push("## Not recovered", "");
    for (const field of analysis.notRecovered) lines.push(`- \`${field}\``);
    lines.push("");
  }

  if (analysis.unsupported.length) {
    lines.push("## Unsupported features", "");
    for (const item of analysis.unsupported) {
      lines.push(`- \`${item.code}\`: ${item.message}`);
    }
    lines.push(
      "",
      "Keep the `.eprj3` project as the source of truth. Unsupported features",
      "cannot be dropped or approximated safely.",
      "",
    );
  } else {
    lines.push(
      "## Next steps",
      "",
      "Run `just verify-import <project>` to rebuild the extracted design in temporary",
      "storage and compare the rebuilt project with the source. Adoption is separate.",
      "",
    );
  }
  return `${lines.join("\n")}\n`;
}

export function renderParityReport(comparison) {
  const lines = [
    "# Import parity report",
    "",
    `Status: **${comparison.ok ? "equivalent" : "different"}**`,
    `Differences: ${comparison.totalDifferences ?? comparison.differences.length}`,
    "",
  ];
  if (comparison.differences.length === 0) {
    lines.push("The rebuilt project matches the source on every compared semantic field.", "");
  } else {
    lines.push("## Differences", "");
    for (const difference of comparison.differences) {
      lines.push(`- \`${difference.category}\`: ${difference.message}`);
    }
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}
