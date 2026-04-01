#!/usr/bin/env node
/**
 * content/ 스캔 → projects.json 병합·갱신
 * 실행: node scripts/update-projects.mjs (저장소 루트에서)
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(ROOT, "content");
const OUT_FILE = path.join(ROOT, "projects.json");

const ACRONYMS = {
  ux: "UX",
  ui: "UI",
  ai: "AI",
  api: "API",
  id: "ID",
  db: "DB",
};

function formatWord(word) {
  const lower = word.toLowerCase();
  if (ACRONYMS[lower]) return ACRONYMS[lower];
  if (word.length <= 2) return word.toUpperCase();
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** 폴더명 → 사람이 읽기 좋은 title (예: 2026-04-ux-report → UX Report 2026-04) */
function folderNameToTitle(folderName) {
  const m = folderName.match(/^(\d{4}-\d{2})-(.+)$/);
  if (m) {
    const [, datePart, rest] = m;
    const titlePart = rest
      .split("-")
      .filter(Boolean)
      .map(formatWord)
      .join(" ");
    return `${titlePart} ${datePart}`.trim();
  }
  return folderName
    .split("-")
    .filter(Boolean)
    .map(formatWord)
    .join(" ");
}

function categoryFromFolderName(folderName) {
  const n = folderName.toLowerCase();
  if (n.includes("report")) return "report";
  if (n.includes("demo")) return "demo";
  return "project";
}

/** 폴더명 기반 태그 추론 (없으면 General) */
function inferTagsFromFolderName(folderName) {
  const s = folderName.toLowerCase().replace(/-/g, " ");
  const spaced = ` ${s} `;
  const tags = new Set();

  if (/\bux\b/.test(spaced)) tags.add("UX");
  if (/\bai\b/.test(spaced)) tags.add("AI");
  if (/\bmap\b/.test(spaced)) tags.add("Mobility");
  if (/\bev\b/.test(spaced)) tags.add("Mobility");
  if (/\btravel\b/.test(spaced)) tags.add("Travel");

  if (tags.size === 0) tags.add("General");
  return [...tags];
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function readExisting() {
  try {
    const raw = fs.readFileSync(OUT_FILE, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function listProjectFolders() {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  const names = fs.readdirSync(CONTENT_DIR, { withFileTypes: true });
  const out = [];
  for (const ent of names) {
    if (!ent.isDirectory()) continue;
    const folder = ent.name;
    const indexPath = path.join(CONTENT_DIR, folder, "index.html");
    if (fs.existsSync(indexPath)) out.push(folder);
  }
  return out.sort();
}

function buildEntry(folder) {
  const thumbRel = `/content/${folder}/thumb.jpg`;
  const thumbAbs = path.join(CONTENT_DIR, folder, "thumb.jpg");
  const thumb = fs.existsSync(thumbAbs)
    ? thumbRel
    : "/assets/thumbs/default.jpg";

  return {
    title: folderNameToTitle(folder),
    desc: "Project preview",
    category: categoryFromFolderName(folder),
    tags: inferTagsFromFolderName(folder),
    thumb,
    url: `/content/${folder}/`,
    date: todayISO(),
  };
}

function mergeAndWrite() {
  const existing = readExisting();
  const urlToEntry = new Map();
  for (const p of existing) {
    if (p && p.url) urlToEntry.set(p.url, { ...p });
  }

  const discovered = listProjectFolders();
  let newCount = 0;

  for (const folder of discovered) {
    const fresh = buildEntry(folder);
    if (urlToEntry.has(fresh.url)) {
      const old = urlToEntry.get(fresh.url);
      urlToEntry.set(fresh.url, {
        ...old,
        title: fresh.title,
        category: fresh.category,
        thumb: fresh.thumb,
        tags: fresh.tags,
      });
    } else {
      urlToEntry.set(fresh.url, fresh);
      newCount++;
    }
  }

  const combined = [...urlToEntry.values()];

  combined.sort((a, b) => {
    const da = String(a.date || "");
    const db = String(b.date || "");
    if (db !== da) return db.localeCompare(da);
    return String(a.title || "").localeCompare(String(b.title || ""));
  });

  const seen = new Set();
  const deduped = [];
  for (const item of combined) {
    const u = item.url;
    if (!u || seen.has(u)) continue;
    seen.add(u);
    deduped.push(item);
  }

  fs.writeFileSync(OUT_FILE, JSON.stringify(deduped, null, 2) + "\n", "utf8");
  console.log(
    `projects.json updated: ${deduped.length} project(s), ${newCount} new.`
  );
}

mergeAndWrite();
