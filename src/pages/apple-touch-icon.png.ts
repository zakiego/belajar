import type { APIRoute } from "astro";
import { renderIcon } from "../og/card";

export const GET: APIRoute = () => new Response(new Uint8Array(renderIcon(180)), { headers: { "Content-Type": "image/png" } });
