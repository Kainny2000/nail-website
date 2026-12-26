import fs from "node:fs/promises";
import path from "node:path";
import { PATHS } from "./paths";
import { mirrorServiceCategories } from "./mirror";
import { categories as defaultCategories, type Category } from "../../data/services";

function filePath(): string {
  return path.join(PATHS.data, "service-categories.json");
}

function isCategory(value: unknown): value is Category {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.name === "string" &&
    typeof item.description === "string" &&
    typeof item.showPricePlus === "boolean"
  );
}

function fallback(): Category[] {
  return defaultCategories.map((category) => ({ ...category }));
}

async function read(): Promise<Category[]> {
  const fp = filePath();
  try {
    const raw = await fs.readFile(fp, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback();
    const categories = parsed.filter(isCategory).map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      showPricePlus: category.showPricePlus,
    }));
    return categories;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return fallback();
    return fallback();
  }
}

async function write(data: Category[]): Promise<void> {
  const fp = filePath();
  const tmp = fp + ".tmp";
  await fs.mkdir(PATHS.data, { recursive: true, mode: 0o700 });
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  await fs.rename(tmp, fp);
  await fs.chmod(fp, 0o600);
  await mirrorServiceCategories(data);
}

function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "categoria";
}

function uniqueId(name: string, existing: Category[]): string {
  const used = new Set(existing.map((category) => category.id));
  const base = slugify(name);
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${base.slice(0, 56)}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export async function getServiceCategories(): Promise<Category[]> {
  return read();
}

export async function createServiceCategory(input: {
  name: string;
  description?: string;
  showPricePlus?: boolean;
}): Promise<Category> {
  const categories = await read();
  const category: Category = {
    id: uniqueId(input.name, categories),
    name: input.name,
    description: input.description ?? "",
    showPricePlus: input.showPricePlus ?? false,
  };
  categories.push(category);
  await write(categories);
  return category;
}

export async function updateServiceCategory(
  id: string,
  patch: Partial<Omit<Category, "id">>,
): Promise<Category | null> {
  const categories = await read();
  const index = categories.findIndex((category) => category.id === id);
  if (index === -1) return null;
  const updated: Category = { ...categories[index], ...patch, id };
  categories[index] = updated;
  await write(categories);
  return updated;
}

export async function deleteServiceCategory(id: string): Promise<boolean> {
  const categories = await read();
  const index = categories.findIndex((category) => category.id === id);
  if (index === -1) return false;
  categories.splice(index, 1);
  await write(categories);
  return true;
}

export async function reorderServiceCategories(ids: string[]): Promise<Category[]> {
  const categories = await read();
  const byId = new Map(categories.map((category) => [category.id, category]));
  const ordered: Category[] = [];
  for (const id of ids) {
    const category = byId.get(id);
    if (!category) continue;
    ordered.push(category);
    byId.delete(id);
  }
  for (const category of categories) {
    if (byId.has(category.id)) ordered.push(category);
  }
  await write(ordered);
  return ordered;
}
