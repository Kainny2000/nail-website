import type { APIRoute } from "astro";
import { z } from "zod";
import {
  getServiceCategories,
  createServiceCategory,
} from "../../../server/lib/service-categories-store";
import { audit } from "../../../server/lib/audit";

const CreateBody = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).default(""),
  showPricePlus: z.boolean().default(false),
});

export const GET: APIRoute = async () => {
  const items = await getServiceCategories();
  return new Response(JSON.stringify({ items }), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.session) {
    return new Response(JSON.stringify({ error: "Authentication required" }), {
      status: 401,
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
  const parsed = CreateBody.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Invalid body", details: parsed.error.issues }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const existing = await getServiceCategories();
  const duplicate = existing.some(
    (category) => category.name.toLowerCase() === parsed.data.name.toLowerCase(),
  );
  if (duplicate) {
    return new Response(JSON.stringify({ error: "A category with that name already exists" }), {
      status: 409,
      headers: { "Content-Type": "application/json" },
    });
  }
  const item = await createServiceCategory(parsed.data);
  await audit({
    kind: "service-category-create",
    user: locals.session.login,
    ip: locals.ip,
    categoryId: item.id,
  });
  return new Response(JSON.stringify({ ok: true, item }), {
    status: 201,
    headers: { "Content-Type": "application/json" },
  });
};
