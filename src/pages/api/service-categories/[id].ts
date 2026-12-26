import type { APIRoute } from "astro";
import { z } from "zod";
import {
  getServiceCategories,
  updateServiceCategory,
  deleteServiceCategory,
} from "../../../server/lib/service-categories-store";
import { getServices } from "../../../server/lib/services-store";
import { audit } from "../../../server/lib/audit";

const IdParam = z.object({ id: z.string().min(1).max(64) });

const PatchBody = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    showPricePlus: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: "No fields to update" });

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
  const existing = await getServiceCategories();
  if (!existing.some((category) => category.id === parsed.data.id)) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (patchParsed.data.name) {
    const duplicate = existing.some(
      (category) =>
        category.id !== parsed.data.id &&
        category.name.toLowerCase() === patchParsed.data.name!.toLowerCase(),
    );
    if (duplicate) {
      return new Response(JSON.stringify({ error: "A category with that name already exists" }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      });
    }
  }
  const item = await updateServiceCategory(parsed.data.id, patchParsed.data);
  if (!item) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }
  await audit({
    kind: "service-category-update",
    user: locals.session.login,
    ip: locals.ip,
    categoryId: item.id,
  });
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
  const existing = await getServiceCategories();
  if (!existing.some((category) => category.id === parsed.data.id)) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }
  const usedBy = (await getServices()).filter((service) => service.category === parsed.data.id);
  if (usedBy.length > 0) {
    return new Response(
      JSON.stringify({
        error: `This category is still used by ${usedBy.length} service${
          usedBy.length === 1 ? "" : "s"
        }. Move or change those services first.`,
        serviceCount: usedBy.length,
      }),
      {
        status: 409,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
  await deleteServiceCategory(parsed.data.id);
  await audit({
    kind: "service-category-delete",
    user: locals.session.login,
    ip: locals.ip,
    categoryId: parsed.data.id,
  });
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
