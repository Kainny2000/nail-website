import path from "node:path";
import os from "node:os";

function xdgOrFallback(envName: string, fallback: string): string {
  const v = process.env[envName];
  if (v && v.length > 0) return v;
  return fallback;
}

const HOME = os.homedir();

export const PATHS = {
  uploads: xdgOrFallback("UPLOAD_DIR", path.join(HOME, "nail-uploads")),
  data: xdgOrFallback("DATA_DIR", path.join(HOME, "nail-data")),
  logs: xdgOrFallback("LOG_DIR", path.join(HOME, "log")),
  manifest: () =>
    path.join(xdgOrFallback("DATA_DIR", path.join(HOME, "nail-data")), "manifest.json"),
  totp: () => path.join(xdgOrFallback("DATA_DIR", path.join(HOME, "nail-data")), "totp.json"),
  audit: () => path.join(xdgOrFallback("LOG_DIR", path.join(HOME, "log")), "audit.log"),
};

export type MirrorPaths = {
  uploads: string;
  data: string;
};

function overlaps(a: string, b: string): boolean {
  const aRes = path.resolve(a) + path.sep;
  const bRes = path.resolve(b) + path.sep;
  return aRes === bRes || aRes.startsWith(bRes) || bRes.startsWith(aRes);
}

/**
 * Returns the optional one-way mirror target used to copy production content
 * into a development instance. Mirroring is disabled unless both directories
 * are set, and is refused when a target overlaps primary storage so production
 * data can never be overwritten by mirror writes.
 */
export function getMirrorPaths(): MirrorPaths | null {
  const uploads = process.env.MIRROR_UPLOAD_DIR;
  const data = process.env.MIRROR_DATA_DIR;
  if (!uploads || uploads.length === 0 || !data || data.length === 0) return null;

  const targets: MirrorPaths = {
    uploads: path.resolve(uploads),
    data: path.resolve(data),
  };

  const unsafe =
    overlaps(targets.uploads, PATHS.uploads) ||
    overlaps(targets.data, PATHS.data) ||
    overlaps(targets.uploads, PATHS.data) ||
    overlaps(targets.data, PATHS.uploads);
  if (unsafe) {
    console.warn("MIRROR_UPLOAD_DIR/MIRROR_DATA_DIR overlap primary storage; mirroring disabled.");
    return null;
  }

  return targets;
}
