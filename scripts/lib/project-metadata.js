import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const E = require("../../vendor/easyeda-eprj3-skill/scripts/lib/eprj3.js");

const METADATA_FIELDS = [
  ["Supplier Part", "lcsc"],
  ["Manufacturer Part", "manufacturerPart"],
  ["Value", "value"],
];

function mainPageLines(lines) {
  let mainStart = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (E.isDocHeadLine(lines[index])) {
      mainStart = index;
    }
  }
  if (mainStart < 0) {
    return null;
  }
  const head = E.parseRecord(lines[mainStart]);
  if (head?.body?.docType !== "SCH_PAGE") {
    return null;
  }
  return mainStart;
}

function patchSheet(file, partsById) {
  const lines = E.readLines(file);
  const mainStart = mainPageLines(lines);
  if (mainStart === null) {
    return 0;
  }

  const designatorByComponent = new Map();
  const attrsByComponent = new Map();
  let maxTicket = 0;
  let maxZ = 0;
  for (let index = mainStart + 1; index < lines.length; index += 1) {
    const record = E.parseRecord(lines[index]);
    if (!record) {
      continue;
    }
    if (typeof record.ticket === "number") {
      maxTicket = Math.max(maxTicket, record.ticket);
    }
    if (typeof record.body?.zIndex === "number") {
      maxZ = Math.max(maxZ, record.body.zIndex);
    }
    if (record.type !== "ATTR" || !record.body?.parentId) {
      continue;
    }
    const attrs = attrsByComponent.get(record.body.parentId) ?? [];
    attrs.push({ index, record });
    attrsByComponent.set(record.body.parentId, attrs);
    if (record.body.key === "Designator") {
      designatorByComponent.set(
        String(record.body.value),
        record.body.parentId,
      );
    }
  }

  let edits = 0;
  for (const [designator, part] of partsById) {
    const componentId = designatorByComponent.get(designator);
    if (!componentId) {
      continue;
    }
    const componentAttrs = attrsByComponent.get(componentId) ?? [];
    const template =
      componentAttrs.find((item) => item.record.body?.key === "Designator")
        ?.record.body ??
      componentAttrs[0]?.record.body ??
      null;

    for (const [attrKey, field] of METADATA_FIELDS) {
      const rawValue = part[field];
      if (rawValue === undefined || rawValue === null) {
        continue;
      }
      const value = String(rawValue).trim();
      if (!value) {
        continue;
      }
      const existing = componentAttrs.find(
        (item) => item.record.body?.key === attrKey,
      );
      if (existing) {
        if (String(existing.record.body.value ?? "") === value) {
          continue;
        }
        const body = Object.assign({}, existing.record.body, { value });
        const head = Object.assign({}, existing.record.head, {
          type: "ATTR",
        });
        lines[existing.index] = E.formatRecord(head, body);
        existing.record = Object.assign({}, existing.record, { body });
        edits += 1;
        continue;
      }

      maxTicket += 1;
      maxZ += 1;
      const body = Object.assign({}, template ?? {}, {
        x: null,
        y: null,
        rotation: 0,
        color: null,
        fillColor: null,
        fontFamily: null,
        fontSize: null,
        fontWeight: null,
        italic: null,
        underline: null,
        strikeout: null,
        align: null,
        keyVisible: false,
        valueVisible: false,
        locked: false,
        key: attrKey,
        value,
        parentId: componentId,
        zIndex: maxZ,
      });
      const line = E.formatRecord(
        { type: "ATTR", ticket: maxTicket, id: E.uuid16() },
        body,
      );
      lines.push(line);
      componentAttrs.push({
        index: lines.length - 1,
        record: E.parseRecord(line),
      });
      edits += 1;
    }
  }

  if (edits > 0) {
    writeFileSync(file, `${lines.join("\n")}\n`, "utf8");
  }
  return edits;
}

export function patchGeneratedProjectMetadata({ designFile, projectDir }) {
  const design = JSON.parse(readFileSync(designFile, "utf8"));
  const partsById = new Map(
    (design.parts ?? [])
      .filter((part) => part.symbol || part.footprint)
      .map((part) => [String(part.id), part]),
  );
  if (partsById.size === 0) {
    return 0;
  }

  const project = E.Project.load(projectDir);
  let edits = 0;
  for (const sheet of Object.values(project.profile.sheets ?? {})) {
    edits += patchSheet(project.sheetFile(sheet), partsById);
  }
  return edits;
}
