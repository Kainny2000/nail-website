#!/usr/bin/env node
import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const DELETE = args.has("--delete");
const CHECKSUM = args.has("--checksum");

const HOME = os.homedir();

function envOr(name, fallback) {
  const value = process.env[name];
  return value && value.length > 0 ? value : fallback;
}

const sourceUploads = path.resolve(envOr("UPLOAD_DIR", path.join(HOME, "nail-uploads")));
const sourceData = path.resolve(envOr("DATA_DIR", path.join(HOME, "nail-data")));
const mirrorUploadsRaw = process.env.MIRROR_UPLOAD_DIR;
const mirrorDataRaw = process.env.MIRROR_DATA_DIR;

if (!mirrorUploadsRaw || !mirrorDataRaw) {
  console.error("MIRROR_UPLOAD_DIR and MIRROR_DATA_DIR must both be set.");
  process.exit(2);
}

const mirrorUploads = path.resolve(mirrorUploadsRaw);
const mirrorData = path.resolve(mirrorDataRaw);

function overlaps(a, b) {
  const aRes = a + path.sep;
  const bRes = b + path.sep;
  return aRes === bRes || aRes.startsWith(bRes) || bRes.startsWith(aRes);
}

const unsafe =
  overlaps(mirrorUploads, sourceUploads) ||
  overlaps(mirrorData, sourceData) ||
  overlaps(mirrorUploads, sourceData) ||
  overlaps(mirrorData, sourceUploads);
if (unsafe) {
  console.error("Mirror paths overlap the source storage; refusing to run.");
  process.exit(2);
}

const safeName = /^[A-Za-z0-9._-]+$/;

async function statOrNull(file) {
  try {
    return await fs.stat(file);
  } catch {
    return null;
  }
}

async function listFiles(dir) {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  } catch {
    return [];
  }
}

async function hashFile(file) {
  const data = await fs.readFile(file);
  return crypto.createHash("sha256").update(data).digest("hex");
}

function sameSecond(a, b) {
  return Math.trunc(a / 1000) === Math.trunc(b / 1000);
}

const summary = {
  copied: 0,
  deleted: 0,
  manifests: 0,
  skipped: 0,
};

async function syncUploads() {
  const sourceFiles = await listFiles(sourceUploads);
  const sourceSet = new Set(sourceFiles);

  for (const name of sourceFiles) {
    if (!safeName.test(name)) continue;
    const sourcePath = path.join(sourceUploads, name);
    const targetPath = path.join(mirrorUploads, name);
    const sourceStat = await statOrNull(sourcePath);
    if (!sourceStat) continue;
    const targetStat = await statOrNull(targetPath);

    let needsCopy =
      !targetStat ||
      targetStat.size !== sourceStat.size ||
      !sameSecond(targetStat.mtimeMs, sourceStat.mtimeMs);

    if (needsCopy && CHECKSUM && targetStat && targetStat.size === sourceStat.size && !DRY_RUN) {
      const [sourceHash, targetHash] = await Promise.all([
        hashFile(sourcePath),
        hashFile(targetPath),
      ]);
      if (sourceHash === targetHash) {
        await fs.utimes(targetPath, sourceStat.atime, sourceStat.mtime);
        needsCopy = false;
      }
    }

    if (!needsCopy) {
      summary.skipped += 1;
      continue;
    }

    summary.copied += 1;
    if (DRY_RUN) continue;

    await fs.mkdir(mirrorUploads, { recursive: true, mode: 0o700 });
    await fs.copyFile(sourcePath, targetPath);
    await fs.chmod(targetPath, 0o644);
    await fs.utimes(targetPath, sourceStat.atime, sourceStat.mtime);
  }

  if (!DELETE) return;

  for (const name of await listFiles(mirrorUploads)) {
    if (sourceSet.has(name)) continue;
    summary.deleted += 1;
    if (DRY_RUN) continue;
    await fs.unlink(path.join(mirrorUploads, name));
  }
}

async function syncJson(name) {
  const sourcePath = path.join(sourceData, name);
  const sourceStat = await statOrNull(sourcePath);
  if (!sourceStat) return;

  const targetPath = path.join(mirrorData, name);
  let sourceText;
  let targetText;
  try {
    sourceText = await fs.readFile(sourcePath, "utf8");
  } catch {
    return;
  }
  try {
    targetText = await fs.readFile(targetPath, "utf8");
  } catch {
    targetText = null;
  }

  if (sourceText === targetText) {
    summary.skipped += 1;
    return;
  }

  summary.manifests += 1;
  if (DRY_RUN) return;

  await fs.mkdir(mirrorData, { recursive: true, mode: 0o700 });
  const tmp = targetPath + ".tmp";
  await fs.writeFile(tmp, sourceText, { mode: 0o600 });
  await fs.rename(tmp, targetPath);
  await fs.chmod(targetPath, 0o600);
  await fs.utimes(targetPath, sourceStat.atime, sourceStat.mtime);
}

async function main() {
  console.log(`source uploads: ${sourceUploads}`);
  console.log(`source data:    ${sourceData}`);
  console.log(`mirror uploads: ${mirrorUploads}`);
  console.log(`mirror data:    ${mirrorData}`);
  console.log(
    `mode: ${DRY_RUN ? "dry-run" : "apply"}${DELETE ? ", delete extras" : ""}${
      CHECKSUM ? ", checksum" : ""
    }`,
  );

  await syncUploads();
  await syncJson("manifest.json");
  await syncJson("press-on.json");
  await syncJson("services.json");
  await syncJson("service-categories.json");

  console.log(
    `done: copied=${summary.copied} deleted=${summary.deleted} manifests=${summary.manifests} skipped=${summary.skipped}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
