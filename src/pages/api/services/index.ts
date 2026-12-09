import type { APIRoute } from "astro";
import { getServices } from "../../../server/lib/services-store";

export const GET: APIRoute = async () => {
  const services = await getServices();
  return new Response(JSON.stringify({ items: services }), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};
