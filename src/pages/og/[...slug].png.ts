import type { APIRoute, GetStaticPaths } from "astro";
import { lessons, topicLessons, topicOf, topics } from "../../lessons";
import { locales, ogPath, ui } from "../../i18n";
import { renderCard } from "../../og/card";

// One card per page per locale: /og/index.png, /og/https.png, /og/topics/web.png, /og/id/https.png, ...
const slugOf = (path: string) => path.replace(/^\/og\//, "").replace(/\.png$/, "");

export const getStaticPaths: GetStaticPaths = () =>
  locales.flatMap((locale) => {
    const t = ui[locale];
    return [
      { params: { slug: slugOf(ogPath(locale)) }, props: { kicker: "Belajar", title: t.homeHeading, line: t.homeCardLine } },
      ...lessons.map((l) => {
        const text = l.text[locale];
        const topic = topicOf(l.topics[0]).text[locale];
        return { params: { slug: slugOf(ogPath(locale, l.slug)) }, props: { kicker: `Belajar · ${topic}`, title: text.title, line: text.summary } };
      }),
      ...topics.map((tp) => ({
        params: { slug: slugOf(ogPath(locale, `topics/${tp.id}`)) },
        props: { kicker: "Belajar", title: tp.text[locale], line: t.topicCardLine(topicLessons(tp.id).length) },
      })),
    ];
  });

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard(props as { kicker: string; title: string; line: string });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
