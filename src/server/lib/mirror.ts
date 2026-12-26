import fs from "node:fs/promises";
import path from "node:path";
import { PATHS, getMirrorPaths } from "./paths";

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

function isContained(parent: string, child: string): boolean {
  const parentRes = path.resolve(parent) + path.sep;
  return path.resolve(child).startsWith(parentRes);
}

function warn(action: string, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  console.warn(`mirror: failed to ${action}: ${message}`);
}

async function mirrorUploadFile(filename: string, buffer?: Buffer) {
  if (!SAFE_NAME.test(filename)) return;
  const mirror = getMirrorPaths();
  if (!mirror) return;

  const source = path.join(PATHS.uploads, filename);
  const target = path.join(mirror.uploads, filename);
  if (!isContained(mirror.uploads, target)) return;

  try {
    const stat = await fs.stat(source);
    await fs.mkdir(mirror.uploads, { recursive: true, mode: 0o700 });
    if (buffer) {
      await fs.writeFile(target, buffer, { mode: 0o644 });
    } else {
      await fs.copyFile(source, target);
    }
    await fs.chmod(target, 0o644);
    await fs.utimes(target, stat.atime, stat.mtime);
  } catch (err) {
    warn(`copy upload ${filename}`, err);
  }
}

export async function mirrorUpload(filename: string, buffer?: Buffer) {
  await mirrorUploadFile(filename, buffer);
}

export async function mirrorDeleteUpload(filename: string) {
  if (!SAFE_NAME.test(filename)) return;
  const mirror = getMirrorPaths();
  if (!mirror) return;

  const target = path.join(mirror.uploads, filename);
  if (!isContained(mirror.uploads, target)) return;

  try {
    await fs.unlink(target);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      warn(`delete upload ${filename}`, err);
    }
  }
}

async function mirrorJson(filename: string, data: unknown) {
  const mirror = getMirrorPaths();
  if (!mirror) return;

  const target = path.join(mirror.data, filename);
  if (!isContained(mirror.data, target)) return;

  try {
    const next = JSON.stringify(data, null, 2);
    let existing: string | null = null;
    try {
      existing = await fs.readFile(target, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
    if (existing === next) return;

    await fs.mkdir(mirror.data, { recursive: true, mode: 0o700 });
    const tmp = target + ".tmp";
    await fs.writeFile(tmp, next, { mode: 0o600 });
    await fs.rename(tmp, target);
    await fs.chmod(target, 0o600);
  } catch (err) {
    warn(`write ${filename}`, err);
  }
}

export async function mirrorManifest(manifest: unknown) {
  await mirrorJson("manifest.json", manifest);
}

export async function mirrorPressOn(cards: unknown) {
  await mirrorJson("press-on.json", cards);
}

export async function mirrorServices(overrides: unknown) {
  await mirrorJson("services.json", overrides);
}

export async function mirrorServiceCategories(categories: unknown) {
  await mirrorJson("service-categories.json", categories);
}
