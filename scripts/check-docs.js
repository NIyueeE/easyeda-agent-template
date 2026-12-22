#!/usr/bin/env bun

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dir, "..");
const errors = [];

function fail(message) {
  errors.push(message);
}

function read(file) {
  return readFileSync(join(root, file), "utf8");
}

function toPosix(value) {
  return value.split(sep).join("/");
}

function collectMarkdown(dir) {
  const found = [];
  if (!existsSync(dir)) {
    return found;
  }

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    const absolute = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...collectMarkdown(absolute));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      found.push(toPosix(relative(root, absolute)));
    }
  }

  return found;
}

function parseMarkdown(file) {
  const text = read(file);
  const lines = text.split(/\r?\n/u);
  const headings = [];
  const codeFences = [];
  const links = [];
  let openFence = null;

  for (const line of lines) {
    const fence = line.match(/^\s*(`{3,}|~{3,})(.*)$/u);
    if (fence) {
      const marker = fence[1];
      if (!openFence) {
        openFence = { char: marker[0], length: marker.length };
        codeFences.push(fence[2].trim());
      } else if (
        marker[0] === openFence.char &&
        marker.length >= openFence.length
      ) {
        openFence = null;
      }
      continue;
    }

    if (openFence) {
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+/u);
    if (heading) {
      headings.push(heading[1].length);
    }

    const linkPattern = /\]\(([^)\n]+)\)/gu;
    let match;
    while ((match = linkPattern.exec(line)) !== null) {
      let target = match[1].trim();
      if (target.startsWith("<")) {
        const end = target.indexOf(">");
        if (end !== -1) {
          target = target.slice(1, end);
        }
      } else {
        target = target.split(/\s+/u)[0];
      }
      if (target) {
        links.push(target);
      }
    }
  }

  if (openFence) {
    fail(`${file}: unclosed fenced code block`);
  }
  return { text, headings, codeFences, links };
}

function sameArray(left, right) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function normalizeTarget(target) {
  if (/^(?:https?:|mailto:|tel:)/iu.test(target)) {
    return target;
  }
  if (target.startsWith("#")) {
    return "#in-page";
  }
  const pathPart = target.split(/[?#]/u)[0];
  return pathPart.replace(/\.zh\.md$/iu, ".md");
}

function validateLocalLinks(file, links) {
  const base = dirname(join(root, file));
  for (const target of links) {
    if (
      /^(?:[a-z][a-z0-9+.-]*:|\/\/)/iu.test(target) ||
      target.startsWith("#")
    ) {
      continue;
    }

    const clean = target.split(/[?#]/u)[0];
    if (!clean) {
      continue;
    }

    let decoded = clean;
    try {
      decoded = decodeURIComponent(clean);
    } catch {
      // Keep the original path so the existence check reports the bad target.
    }

    if (!existsSync(resolve(base, decoded))) {
      fail(`${file}: broken local link ${target}`);
    }
  }
}

function validateH1(file, doc) {
  const h1Count = doc.headings.filter((level) => level === 1).length;
  if (h1Count !== 1 || doc.headings[0] !== 1) {
    fail(`${file}: expected one leading H1 heading`);
  }
}

function hasExactLine(text, expected) {
  return text.split(/\r?\n/u).some((line) => line.trim() === expected);
}

const parsedCache = new Map();
function parsed(file) {
  if (!parsedCache.has(file)) {
    parsedCache.set(file, parseMarkdown(file));
  }
  return parsedCache.get(file);
}

function checkPair(englishFile, chineseFile) {
  const english = parsed(englishFile);
  const chinese = parsed(chineseFile);

  validateH1(englishFile, english);
  validateH1(chineseFile, chinese);

  if (!sameArray(english.headings, chinese.headings)) {
    fail(
      `${englishFile} and ${chineseFile} have different heading structures ` +
        `(${english.headings.join(" ")} vs ${chinese.headings.join(" ")})`,
    );
  }

  if (!sameArray(english.codeFences, chinese.codeFences)) {
    fail(
      `${englishFile} and ${chineseFile} have different code-block structures`,
    );
  }

  const englishTargets = english.links.map(normalizeTarget);
  const chineseTargets = chinese.links.map(normalizeTarget);
  if (!sameArray(englishTargets, chineseTargets)) {
    fail(`${englishFile} and ${chineseFile} have different link targets`);
  }

  validateLocalLinks(englishFile, english.links);
  validateLocalLinks(chineseFile, chinese.links);
}

const readmeEn = "README.md";
const readmeZh = "README.zh.md";
const readmePresent = [readmeEn, readmeZh].filter((file) =>
  existsSync(join(root, file)),
);
for (const file of [readmeEn, readmeZh]) {
  if (!existsSync(join(root, file))) {
    fail(`${file}: file is missing`);
  }
}

if (readmePresent.length === 2) {
  checkPair(readmeEn, readmeZh);
  const switchLine = "[English](README.md) | [简体中文](README.zh.md)";
  for (const file of [readmeEn, readmeZh]) {
    if (!hasExactLine(parsed(file).text, switchLine)) {
      fail(`${file}: missing language switch "${switchLine}"`);
    }
  }
}

const docsFiles = collectMarkdown(join(root, "docs")).toSorted();
const docsSet = new Set(docsFiles);
const englishDocs = docsFiles.filter((file) => !file.endsWith(".zh.md"));
const chineseDocs = docsFiles.filter((file) => file.endsWith(".zh.md"));

for (const englishFile of englishDocs) {
  const chineseFile = englishFile.replace(/\.md$/u, ".zh.md");
  if (!docsSet.has(chineseFile)) {
    fail(`${englishFile}: missing Chinese mirror ${chineseFile}`);
    continue;
  }
  checkPair(englishFile, chineseFile);

  const englishBase = englishFile.split("/").at(-1);
  const chineseBase = chineseFile.split("/").at(-1);
  const englishSwitch = `> English | [简体中文](${chineseBase})`;
  const chineseSwitch = `> [English](${englishBase}) | 简体中文`;

  if (!hasExactLine(parsed(englishFile).text, englishSwitch)) {
    fail(`${englishFile}: missing language switch "${englishSwitch}"`);
  }
  if (!hasExactLine(parsed(chineseFile).text, chineseSwitch)) {
    fail(`${chineseFile}: missing language switch "${chineseSwitch}"`);
  }
}

for (const chineseFile of chineseDocs) {
  const englishFile = chineseFile.replace(/\.zh\.md$/u, ".md");
  if (!docsSet.has(englishFile)) {
    fail(`${chineseFile}: missing English source ${englishFile}`);
  }
}

if (readmePresent.length === 2) {
  const readmeEnText = parsed(readmeEn).text;
  const readmeZhText = parsed(readmeZh).text;
  for (const englishFile of englishDocs) {
    const chineseFile = englishFile.replace(/\.md$/u, ".zh.md");
    if (!readmeEnText.includes(`](${englishFile})`)) {
      fail(`${readmeEn}: missing documentation index link to ${englishFile}`);
    }
    if (!readmeZhText.includes(`](${chineseFile})`)) {
      fail(`${readmeZh}: missing documentation index link to ${chineseFile}`);
    }
  }
}

if (existsSync(join(root, "justfile"))) {
  const recipes = new Set();
  for (const line of read("justfile").split(/\r?\n/u)) {
    const match = line.match(
      /^([a-zA-Z_][a-zA-Z0-9_-]*)(?:[ \t]+[^:]*)?:(?!=)/u,
    );
    if (match) {
      recipes.add(match[1]);
    }
  }

  const filesToScan = [
    ...readmePresent,
    ...docsFiles.filter((file) => existsSync(join(root, file))),
  ];
  for (const file of filesToScan) {
    const matches = parsed(file).text.matchAll(/`just ([a-z][a-z0-9-]*)/gu);
    for (const match of matches) {
      if (!recipes.has(match[1])) {
        fail(`${file}: cites unknown just recipe "${match[1]}"`);
      }
    }
  }
} else {
  fail("justfile: file is missing");
}

if (errors.length > 0) {
  console.error(`Documentation check failed with ${errors.length} issue(s):`);
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

const pairCount = (readmePresent.length === 2 ? 1 : 0) + englishDocs.length;
const fileCount = readmePresent.length + docsFiles.length;
console.log(
  `Documentation check passed: ${pairCount} bilingual pair(s), ${fileCount} Markdown file(s).`,
);
