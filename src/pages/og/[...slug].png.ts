import type { APIRoute, GetStaticPaths } from "astro";
import { getTrack, lessonLocales, lessons } from "../../lessons";
import { locales, ogPath, ui } from "../../i18n";
import { renderCard } from "../../og/card";

// One card per page per locale: /og/index.png, /og/https.png, /og/id/index.png, /og/id/https.png, ...
const slugOf = (path: string) => path.replace(/^\/og\//, "").replace(/\.png$/, "");

export const getStaticPaths: GetStaticPaths = () =>
  locales.flatMap((locale) => {
    const t = ui[locale];
    return [
      { params: { slug: slugOf(ogPath(locale)) }, props: { kicker: "Kelas", title: t.homeHeading, line: t.homeCardLine } },
      ...lessons.filter((l) => lessonLocales(l).includes(locale)).map((l) => {
        const text = l.text[locale];
        return { params: { slug: slugOf(ogPath(locale, l.slug)) }, props: { kicker: `Kelas · ${getTrack(l.track).text[locale]}`, title: text.title, line: text.summary } };
      }),
    ];
  });

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard(props as { kicker: string; title: string; line: string });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
