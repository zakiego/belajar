// The rendering pipeline as data. No DOM here: main.ts feeds this to the browser's own parser.

export const HTML = `<body>
  <h1>Sale</h1>
  <p class="note">Ends <b>today</b></p>
  <div class="ad">Ad</div>
</body>`;

export const CSS = `body { margin: 0; font: 16px/24px sans-serif; }
h1 { font-size: 32px; line-height: 40px; margin: 0 0 8px; }
.note { margin: 0; color: gray; }
.ad { display: none; }`;

export const VIEWPORT = 360;

export type Rule = { selector: string; decls: [string, string][] };

// A tiny CSS parser, enough for flat rules like the ones above.
export function parseCss(text: string): Rule[] {
  return [...text.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({
    selector: m[1].trim(),
    decls: m[2]
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const at = d.indexOf(":");
        return [d.slice(0, at).trim(), d.slice(at + 1).trim()] as [string, string];
      }),
  }));
}

export type Box = { name: string; x: number; y: number; w: number; h: number };

// Block layout for this one document. Every block is as wide as the screen and they stack
// top to bottom. Heights come straight from the line-heights, so no font metrics are needed.
export function layoutBoxes(width = VIEWPORT): Box[] {
  const h1 = { name: "h1", x: 0, y: 0, w: width, h: 40 };
  const p = { name: "p.note", x: 0, y: h1.h + 8, w: width, h: 24 };
  const body = { name: "body", x: 0, y: 0, w: width, h: p.y + p.h };
  return [body, h1, p];
}

export type Stage = "style" | "layout" | "paint" | "composite";
export const STAGES: Stage[] = ["style", "layout", "paint", "composite"];
export type Prop = "width" | "top" | "color" | "transform" | "opacity";
export const PROPS: Prop[] = ["width", "top", "color", "transform", "opacity"];

// Which stages a change to each property wakes up, when JavaScript sets it once.
export const RUNS: Record<Prop, Stage[]> = {
  width: ["style", "layout", "paint", "composite"],
  top: ["style", "layout", "paint", "composite"],
  color: ["style", "paint", "composite"],
  transform: ["style", "composite"],
  opacity: ["style", "composite"],
};

export type Kind = "reflow" | "repaint" | "composite";
export const kindOf = (p: Prop): Kind => (RUNS[p].includes("layout") ? "reflow" : RUNS[p].includes("paint") ? "repaint" : "composite");

// The two values the demo box flips between. Colors are design tokens.
export const VALUES: Record<Prop, [string, string]> = {
  width: ["96px", "160px"],
  top: ["0px", "24px"],
  color: ["var(--text-2)", "var(--amber)"],
  transform: ["translateX(0px)", "translateX(48px)"],
  opacity: ["1", "0.4"],
};

// How often each stage runs during a 1 s animation at 60 frames per second.
export const perSecond = (p: Prop, s: Stage, fps = 60) => (RUNS[p].includes(s) ? fps : 0);

export type Order = "interleaved" | "batched";

// Forced (synchronous) layouts while a loop reads then writes n elements. The first read
// finds a clean layout, every later read finds the previous write and has to lay out again.
export const forcedLayouts = (n: number, order: Order) => (order === "interleaved" ? Math.max(0, n - 1) : 0);

// The width a bar flips to on each run, so every write really changes layout.
export const nextWidth = (w: number) => (w <= 8 ? 14 : 8);
