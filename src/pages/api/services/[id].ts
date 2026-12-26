import type { APIRoute } from "astro";
import { z } from "zod";
import {
  getServices,
  updateServiceOverride,
  resetServiceOverride,
} from "../../../server/lib/services-store";
import { audit } from "../../../server/lib/audit";
import { getServiceCategories } from "../../../server/lib/service-categories-store";

const ICONS = [
  "/icons/Hard_nails.svg",
  "/icons/Soft_nails.svg",
  "/icons/File_nails.svg",
  "/icons/Pedicure.svg",
];

const IdParam = z.object({ id: z.string().min(1).max(64) });

const PatchBody = z
  .object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    price: z.number().int().min(0).max(100000).optional(),
    icon: z
      .string()
      .refine((v) => ICONS.includes(v), { message: "Invalid icon" })
      .optional(),
    category: z.string().min(1).max(64).optional(),
    isAddon: z.boolean().optional(),
    basePrice: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: "No fields to update" });

async function mergedService(id: string) {
  const services = await getServices();
  return services.find((s) => s.id === id) ?? null;
}

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  if (!locals.session) {
    return new Response(JSON.stringify({ error: "Authentication required" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  const parsed = IdParam.safeParse(params);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Invalid id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const patchParsed = PatchBody.safeParse(body);
  if (!patchParsed.success) {
    return new Response(
      JSON.stringify({ error: "Invalid body", details: patchParsed.error.issues }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
  if (patchParsed.data.category) {
    const categories = await getServiceCategories();
    if (!categories.some((category) => category.id === patchParsed.data.category)) {
      return new Response(JSON.stringify({ error: "Invalid category" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
  }
  const updated = await updateServiceOverride(parsed.data.id, patchParsed.data);
  if (!updated) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }
  await audit({
    kind: "service-update",
    user: locals.session.login,
    ip: locals.ip,
    serviceId: updated.id,
  });
  const item = await mergedService(updated.id);
  return new Response(JSON.stringify({ ok: true, item }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  if (!locals.session) {
    return new Response(JSON.stringify({ error: "Authentication required" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  const parsed = IdParam.safeParse(params);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Invalid id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const existing = await mergedService(parsed.data.id);
  if (!existing) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }
  await resetServiceOverride(parsed.data.id);
  await audit({
    kind: "service-reset",
    user: locals.session.login,
    ip: locals.ip,
    serviceId: parsed.data.id,
  });
  const item = await mergedService(parsed.data.id);
  return new Response(JSON.stringify({ ok: true, item }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
