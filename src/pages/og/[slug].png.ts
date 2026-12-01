import type { APIRoute, GetStaticPaths } from "astro";
import { lessons } from "../../lessons";
import { renderCard } from "../../og/card";

export const getStaticPaths: GetStaticPaths = () => [
  { params: { slug: "index" }, props: { kicker: "Kelas", title: "Learn how the web works by clicking through it", line: "Interactive lessons with code you watch run" } },
  ...lessons.map((l) => ({ params: { slug: l.slug }, props: { kicker: `Kelas · ${l.topic}`, title: l.title, line: l.summary } })),
];

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard(props as { kicker: string; title: string; line: string });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
