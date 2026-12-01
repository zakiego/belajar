import type { APIRoute } from "astro";
import { tileSvg } from "../brand";

export const GET: APIRoute = () => new Response(tileSvg({ radius: 8 }), { headers: { "Content-Type": "image/svg+xml" } });
