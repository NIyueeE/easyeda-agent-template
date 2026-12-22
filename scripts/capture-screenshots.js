import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { inflateRawSync } from "node:zlib";
import { clientStageProjectDir } from "./lib/client-stage.js";

const root = resolve(import.meta.dir, "..");
const design = JSON.parse(readFileSync(join(root, "design.json"), "utf8"));
const projectName = String(design.name ?? "").trim();
if (!projectName) {
  console.error("design.json must define a non-empty name.");
  process.exit(1);
}

const projectDir = clientStageProjectDir(root, projectName);
const screenshotsDir = join(root, "build", "screenshots");
const rawDir = join(screenshotsDir, ".raw");
const officialEda = join(
  root,
  "vendor",
  "easyeda-eprj3-skill",
  "scripts",
  "eda.js",
);
const sheetNames = Array.isArray(design.sheetNames)
  ? design.sheetNames.map(String)
  : [];

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ZIP_SIGNATURE = 0x04034b50;

function u16(data, offset) {
  return data.readUInt16LE(offset);
}

function u32(data, offset) {
  return data.readUInt32LE(offset);
}

function isPng(data) {
  return data.length >= PNG_SIGNATURE.length
    && PNG_SIGNATURE.equals(data.subarray(0, PNG_SIGNATURE.length));
}

function isZip(data) {
  return data.length >= 4 && u32(data, 0) === ZIP_SIGNATURE;
}

function sanitizeName(value) {
  return String(value)
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, "_")
    .trim();
}

function pageFromEntry(entryName) {
  for (const page of sheetNames) {
    if (entryName.includes(`-${page}_`)) return sanitizeName(page);
  }

  const stem = basename(entryName)
    .replace(/\.png$/i, "")
    .replace(/_\d{4}-\d{2}-\d{2}$/, "");
  const separator = stem.indexOf("-");
  return sanitizeName(separator >= 0 ? stem.slice(separator + 1) : stem);
}

function readZipPngs(data) {
  let eocd = -1;
  const lower = Math.max(0, data.length - 65557);
  for (let i = data.length - 22; i >= lower; i -= 1) {
    if (u32(data, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return [];

  const count = u16(data, eocd + 10);
  let offset = u32(data, eocd + 16);
  const entries = [];

  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > data.length || u32(data, offset) !== 0x02014b50) break;
    const method = u16(data, offset + 10);
    const compressedSize = u32(data, offset + 20);
    const nameLength = u16(data, offset + 28);
    const extraLength = u16(data, offset + 30);
    const commentLength = u16(data, offset + 32);
    const localOffset = u32(data, offset + 42);
    const name = data
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString("utf8");
    offset += 46 + nameLength + extraLength + commentLength;

    if (!name.toLowerCase().endsWith(".png")) continue;
    if (localOffset + 30 > data.length || u32(data, localOffset) !== ZIP_SIGNATURE) {
      continue;
    }

    const localNameLength = u16(data, localOffset + 26);
    const localExtraLength = u16(data, localOffset + 28);
    const payloadOffset = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = data.subarray(
      payloadOffset,
      payloadOffset + compressedSize,
    );
    let png;
    if (method === 0) png = Buffer.from(compressed);
    else if (method === 8) png = inflateRawSync(compressed);
    else continue;

    if (isPng(png)) entries.push({ name, page: pageFromEntry(name), data: png });
  }

  return entries;
}

function runEda(doc) {
  const result = spawnSync(
    process.execPath,
    [
      officialEda,
      "screenshot",
      "--dir",
      projectDir,
      "--out",
      rawDir,
      "--doc",
      doc,
    ],
    { cwd: root, env: process.env, encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr?.trim() || `EasyEDA screenshot failed for ${doc}`);
  }
}

rmSync(screenshotsDir, { recursive: true, force: true });
mkdirSync(rawDir, { recursive: true });

try {
  runEda("sch");
  runEda("pcb");

  const output = new Map();
  for (const file of readdirSync(rawDir).sort()) {
    const path = join(rawDir, file);
    if (!existsSync(path)) continue;
    const data = readFileSync(path);
    const rawName = basename(file, ".png");

    if (isPng(data)) {
      output.set(sanitizeName(rawName), data);
      continue;
    }

    if (!isZip(data)) continue;
    const entries = readZipPngs(data);
    const preferred = sheetNames.includes(rawName)
      ? entries.find((entry) => entry.page === sanitizeName(rawName))
      : null;
    if (preferred) {
      output.set(preferred.page, preferred.data);
    } else {
      for (const entry of entries) output.set(entry.page, entry.data);
    }
  }

  if (!output.size) {
    throw new Error("EasyEDA screenshot output contained no PNG images.");
  }

  for (const [name, data] of output) {
    const destination = join(screenshotsDir, `${name}.png`);
    writeFileSync(destination, data);
    console.log(`Wrote ${destination}`);
  }
} finally {
  rmSync(rawDir, { recursive: true, force: true });
}
