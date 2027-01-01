import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { inkSvg, tileSvg } from "../brand";

// Satori reads woff but not woff2, and @fontsource 6 ships only woff2, so the
// woff cuts from @fontsource/inter 5.3.2 and @fontsource/jetbrains-mono 5.3.1
// live in src/og/fonts (OFL, see the OFL-*.txt files there). Read relative to
// the project root, where the build runs, since the bundled chunk moves away
// from this file.
const font = (file: string) => readFile(join(process.cwd(), "src/og/fonts", file));

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 500; style: "normal" }[]> | undefined;
const loadFonts = () =>
  (fonts ??= Promise.all([
    font("inter-latin-500-normal.woff").then((data) => ({ name: "Inter", data, weight: 500 as const, style: "normal" as const })),
    font("inter-latin-400-normal.woff").then((data) => ({ name: "Inter", data, weight: 400 as const, style: "normal" as const })),
    font("jetbrains-mono-latin-500-normal.woff").then((data) => ({ name: "JetBrains Mono", data, weight: 500 as const, style: "normal" as const })),
  ]));

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Node | string)[]): Node => ({
  type,
  props: { style, children: children.length === 1 ? children[0] : children },
});

const markIcon = `data:image/svg+xml;base64,${Buffer.from(inkSvg()).toString("base64")}`;

// 1200x630 share card in the site's dark palette: mark, kicker, title, one line, domain.
export async function renderCard({ kicker, title, line }: { kicker: string; title: string; line: string }) {
  const content = h(
    "div",
    { width: 1056, height: 486, display: "flex", flexDirection: "column", justifyContent: "space-between" },
    h(
      "div",
      { width: 1056, display: "flex", alignItems: "center", justifyContent: "space-between" },
      h(
        "div",
        { display: "flex", alignItems: "center", gap: 16, fontSize: 26, color: "#d0d6e0", fontWeight: 500 },
        h(
          "div",
          { width: 48, height: 48, borderRadius: 12, background: "#141516", border: "1px solid #34343a", display: "flex", alignItems: "center", justifyContent: "center" },
          { type: "img", props: { src: markIcon, width: 34, height: 34 } },
        ),
        kicker,
      ),
      h("div", { fontFamily: "JetBrains Mono", fontSize: 22, color: "#8a8f98" }, "belajar.zakiego.com"),
    ),
    h(
      "div",
      { width: 1056, display: "flex", flexDirection: "column", gap: 24 },
      h("div", { fontSize: 72, fontWeight: 500, lineHeight: 1.05, letterSpacing: -1.6, width: 980 }, title),
      h("div", { fontSize: 32, fontWeight: 400, color: "#8a8f98", lineHeight: 1.35, width: 980 }, line),
    ),
  );
  const tree = h(
    "div",
    { width: 1200, height: 630, display: "flex", alignItems: "center", justifyContent: "center", background: "#08090a", color: "#f7f8f8", fontFamily: "Inter" },
    content,
  );
  const svgOut = await satori(tree as never, { width: 1200, height: 630, fonts: await loadFonts() });
  return new Resvg(svgOut, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
}

export function renderIcon(size: number) {
  return new Resvg(tileSvg({ size }), { fitTo: { mode: "width", value: size } }).render().asPng();
}
