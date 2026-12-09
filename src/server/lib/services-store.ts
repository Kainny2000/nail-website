import fs from "node:fs/promises";
import path from "node:path";
import { PATHS } from "./paths";
import { mirrorServices } from "./mirror";
import { services as defaultServices, type Service } from "../../data/services";

export type ServiceOverride = {
  id: string;
  name?: string;
  description?: string;
  price?: number;
  icon?: string;
  category?: string;
  isAddon?: boolean;
  basePrice?: boolean;
  updatedAt: string;
};

type ServiceOverrideManifest = ServiceOverride[];

let cache: ServiceOverrideManifest | null = null;
let cacheMtime = 0;

function filePath(): string {
  return path.join(PATHS.data, "services.json");
}

async function read(): Promise<ServiceOverrideManifest> {
  const fp = filePath();
  try {
    const raw = await fs.readFile(fp, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      await fs.mkdir(PATHS.data, { recursive: true, mode: 0o700 });
      await fs.writeFile(fp, "[]", { mode: 0o600 });
      await fs.chmod(fp, 0o600);
      return [];
    }
    return [];
  }
}

async function write(data: ServiceOverrideManifest): Promise<void> {
  const fp = filePath();
  const tmp = fp + ".tmp";
  await fs.mkdir(PATHS.data, { recursive: true, mode: 0o700 });
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  await fs.rename(tmp, fp);
  await fs.chmod(fp, 0o600);
  cache = data;
  cacheMtime = Date.now();
  await mirrorServices(data);
}

export async function getServiceOverrides(): Promise<ServiceOverrideManifest> {
  const fp = filePath();
  let stat;
  try {
    stat = await fs.stat(fp);
  } catch {
    stat = null;
  }
  const mtime = stat?.mtimeMs ?? 0;
  if (cache && mtime === cacheMtime) return cache;
  cache = await read();
  cacheMtime = mtime;
  return cache;
}

function hasDefault(id: string): boolean {
  return defaultServices.some((s) => s.id === id);
}

export async function getServices(): Promise<Service[]> {
  const overrides = await getServiceOverrides();
  const byId = new Map(overrides.map((o) => [o.id, o]));
  return defaultServices.map((service) => {
    const override = byId.get(service.id);
    if (!override) return service;
    const { id: _id, updatedAt: _updatedAt, ...patch } = override;
    return { ...service, ...patch, id: service.id };
  });
}

export async function updateServiceOverride(
  id: string,
  patch: Partial<Omit<ServiceOverride, "id" | "updatedAt">>,
): Promise<ServiceOverride | null> {
  if (!hasDefault(id)) return null;
  const overrides = await getServiceOverrides();
  const idx = overrides.findIndex((o) => o.id === id);
  const now = new Date().toISOString();
  if (idx === -1) {
    const created: ServiceOverride = { id, ...patch, updatedAt: now };
    overrides.push(created);
    await write(overrides);
    return created;
  }
  const updated: ServiceOverride = { ...overrides[idx], ...patch, id, updatedAt: now };
  overrides[idx] = updated;
  await write(overrides);
  return updated;
}

export async function resetServiceOverride(id: string): Promise<boolean> {
  const overrides = await getServiceOverrides();
  const idx = overrides.findIndex((o) => o.id === id);
  if (idx === -1) return false;
  overrides.splice(idx, 1);
  await write(overrides);
  return true;
}
