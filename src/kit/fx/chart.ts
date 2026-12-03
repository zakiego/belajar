// fx chart: numbers drawn as marks that grow, fill, race and cross a line. Styles in chart.css.
// Bars grow with scaleX or scaleY and rings fill with stroke-dashoffset, so nothing animates layout.
import { esc } from "../util";
import { type Ctx, all, background, center, clamp01, ease, lag, make, percent, place, reset, timing, together, whole, xy } from "./core";
import { countTo } from "./text";

// A color token from global.css. Helpers set it on a mark as --fx-tone.
export type Tone = "text" | "text-2" | "muted" | "line-3" | "green" | "red" | "amber";
const tone = (t: Tone) => `--fx-tone:var(--${t})`;

type Format = (n: number) => string;

// 1. Horizontal bars that race. raceTo grows each bar to its new value and slides the rows into rank order.
export function raceHtml(rows: { label: string; value: number }[], format: Format = whole) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<div class="fx-race">${rows.map((r, k) => `<div class="fx-race-row" data-key="${k}" data-v="${r.value}"><span class="fx-race-label">${esc(r.label)}</span><span class="fx-race-track"><i style="transform:scaleX(${(r.value / max).toFixed(4)})"></i></span><span class="fx-race-num">${esc(format(r.value))}</span></div>`).join("")}</div>`;
}

// values follow the order the rows were first given in. The leader fills the track.
export async function raceTo(ctx: Ctx, root: HTMLElement, values: number[], ms = 1200, format: Format = whole) {
  const box = root.querySelector<HTMLElement>(".fx-race")!;
  const rows = all(box, ".fx-race-row");
  const fills = rows.map((r) => r.querySelector<HTMLElement>(".fx-race-track i")!);
  reset([...rows, ...fills]);
  const next = rows.map((r) => values[Number(r.dataset.key)] ?? Number(r.dataset.v));
  const max = Math.max(1, ...next);
  const order = rows.map((_, i) => i).sort((a, b) => next[b] - next[a]);
  const rank: number[] = [];
  order.forEach((i, r) => {
    rank[i] = r;
  });
  // Rows move by the gap between slot centers, so any row gap works.
  const slots = rows.map((r) => center(r, box).y);
  await together(
    ...rows.map((row, i) =>
      together(
        ctx.animate(row, [{ transform: "none" }, { transform: `translateY(${slots[rank[i]] - slots[i]}px)` }], timing(ms, ease.inOut)),
        ctx.animate(fills[i], [{ transform: getComputedStyle(fills[i]).transform }, { transform: `scaleX(${next[i] / max})` }], timing(ms, ease.inOut)),
        countTo(ctx, row.querySelector<HTMLElement>(".fx-race-num")!, Number(row.dataset.v), next[i], ms, format),
      ),
    ),
  );
  // Commit the new order and sizes, so the next race measures from the real layout.
  for (const i of order) box.append(rows[i]);
  rows.forEach((row, i) => {
    row.dataset.v = String(next[i]);
    fills[i].style.transform = `scaleX(${next[i] / max})`;
  });
  reset([...rows, ...fills]);
}

// 2. One measure before and after a change. The after bar starts at the before value and moves to its own, then the change shows.
// better says which way is good news, which picks the change's color.
export function beforeAfterHtml(before: { label: string; value: number }, after: { label: string; value: number }, better: "lower" | "higher" = "lower", format: Format = whole) {
  const max = Math.max(1, before.value, after.value);
  const change = before.value ? (after.value - before.value) / before.value : 0;
  const good = better === "lower" ? change <= 0 : change >= 0;
  const row = (cls: string, label: string, value: number) =>
    `<div class="fx-ba-row ${cls}"><span class="fx-ba-label">${esc(label)}</span><span class="fx-ba-track"><i style="transform:scaleX(${(value / max).toFixed(4)})"></i></span><span class="fx-ba-num">${esc(format(value))}</span></div>`;
  return `<div class="fx-ba" data-before="${before.value}" data-after="${after.value}" data-max="${max}">${row("fx-ba-before", before.label, before.value)}${row("fx-ba-after", after.label, before.value)}<span class="fx-ba-change" style="${tone(good ? "green" : "red")}">${change > 0 ? "+" : ""}${Math.round(change * 100)}%</span></div>`;
}

export async function playBeforeAfter(ctx: Ctx, root: HTMLElement, ms = 1000, format: Format = whole) {
  const box = root.querySelector<HTMLElement>(".fx-ba")!;
  const after = box.querySelector<HTMLElement>(".fx-ba-after")!;
  const fill = after.querySelector(".fx-ba-track i")!;
  const change = box.querySelector(".fx-ba-change")!;
  const [from, to, max] = [box.dataset.before, box.dataset.after, box.dataset.max].map(Number);
  reset([fill, change]);
  await together(
    ctx.animate(fill, [{ transform: `scaleX(${from / max})` }, { transform: `scaleX(${to / max})` }], timing(ms, ease.inOut)),
    countTo(ctx, after.querySelector<HTMLElement>(".fx-ba-num")!, from, to, ms, format),
  );
  await ctx.animate(change, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], timing(400));
}

// 3. A small line chart that draws left to right, then marks its last point and shades the area under it.
export function sparklineHtml(values: number[], w = 240, h = 56) {
  const list = values.length ? values : [0];
  const min = Math.min(...list);
  const span = Math.max(...list) - min || 1;
  const pad = 4;
  const pts = list.map((v, k) => ({ x: pad + (k / Math.max(1, list.length - 1)) * (w - pad * 2), y: pad + (1 - (v - min) / span) * (h - pad * 2) }));
  const line = `M${pts.map(xy).join("L")}`;
  const first = pts[0];
  const last = pts[pts.length - 1];
  return `<svg class="fx-spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="fx-spark-area" d="${line}L${last.x.toFixed(1)} ${h}L${first.x.toFixed(1)} ${h}Z"/><path class="fx-spark-line" d="${line}" pathLength="1"/><circle class="fx-spark-dot" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3"/></svg>`;
}

export async function drawSparkline(ctx: Ctx, root: HTMLElement, ms = 1400) {
  const box = root.querySelector<SVGSVGElement>(".fx-spark")!;
  const [area, line, dot] = [".fx-spark-area", ".fx-spark-line", ".fx-spark-dot"].map((s) => box.querySelector(s)!);
  reset([area, line, dot]);
  // Linear, so the pen moves through time at an even pace.
  await ctx.animate(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing(ms, "linear"));
  await together(
    ctx.animate(dot, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "none" }], timing(300)),
    ctx.animate(area, [{ opacity: 0 }, { opacity: 1 }], timing(600)),
  );
}

// The gauge's half circle, in its own viewBox units.
const GAUGE = { cx: 60, cy: 62, r: 50 };
const onGauge = (t: number, r: number) => {
  const a = Math.PI * (1 + t);
  return { x: GAUGE.cx + Math.cos(a) * r, y: GAUGE.cy + Math.sin(a) * r };
};
const gaugeArc = (a: number, b: number) => `M${xy(onGauge(a, GAUGE.r))}A${GAUGE.r} ${GAUGE.r} 0 0 1 ${xy(onGauge(b, GAUGE.r))}`;
const needleTurn = (v: number) => `rotate(${(v - 0.5) * 180}deg)`;

// 4. A half-circle meter whose needle swings to a value from 0 to 1. danger paints the arc red from that value up.
export function gaugeHtml(value = 0, danger?: number, format: Format = percent) {
  const v = clamp01(value);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => `M${xy(onGauge(t, 38))}L${xy(onGauge(t, 43))}`).join("");
  const zone = danger === undefined ? "" : `<path class="fx-gauge-danger" d="${gaugeArc(clamp01(danger), 1)}"/>`;
  // The outer group puts the hub at 0 0, so the needle turns around it.
  return `<div class="fx-gauge" data-v="${v}"${danger === undefined ? "" : ` data-danger="${clamp01(danger)}"`}><svg viewBox="0 0 120 68" aria-hidden="true"><path class="fx-gauge-track" d="${gaugeArc(0, 1)}"/>${zone}<path class="fx-gauge-ticks" d="${ticks}"/><g transform="translate(${GAUGE.cx} ${GAUGE.cy})"><g class="fx-gauge-needle" style="transform:${needleTurn(v)}"><line x1="0" y1="6" x2="0" y2="-42"/><circle r="4"/></g></g></svg><span class="fx-gauge-num">${esc(format(v))}</span></div>`;
}

export async function setGauge(ctx: Ctx, root: HTMLElement, value: number, ms = 1000, format: Format = percent) {
  const box = root.querySelector<HTMLElement>(".fx-gauge")!;
  const from = Number(box.dataset.v);
  const to = clamp01(value);
  await together(
    ctx.animate(box.querySelector(".fx-gauge-needle")!, [{ transform: needleTurn(from) }, { transform: needleTurn(to) }], timing(ms, ease.inOut)),
    countTo(ctx, box.querySelector<HTMLElement>(".fx-gauge-num")!, from, to, ms, format),
  );
  box.dataset.v = String(to);
  box.classList.toggle("fx-alarm", box.dataset.danger !== undefined && to >= Number(box.dataset.danger));
}

// 5. Columns side by side that grow to their values together, each number riding its column's top. The winner lights up.
export function versusHtml(cols: { label: string; value: number }[], format: Format = whole) {
  const max = Math.max(1, ...cols.map((c) => c.value));
  return `<div class="fx-vs">${cols.map((c) => `<div class="fx-vs-col" data-v="${c.value}" data-scale="${(c.value / max).toFixed(4)}"><span class="fx-vs-num">${esc(format(0))}</span><span class="fx-vs-bar"><i></i></span><span class="fx-vs-label">${esc(c.label)}</span></div>`).join("")}</div>`;
}

// lowerWins marks the smallest column instead, for things like latency.
export async function growVersus(ctx: Ctx, root: HTMLElement, ms = 1100, lowerWins = false, format: Format = whole) {
  const cols = all(root, ".fx-vs-col");
  const values = cols.map((c) => Number(c.dataset.v));
  const best = lowerWins ? Math.min(...values) : Math.max(...values);
  for (const col of cols) col.classList.remove("fx-win");
  await together(
    ...cols.map((col, k) => {
      const bar = col.querySelector<HTMLElement>(".fx-vs-bar")!;
      const num = col.querySelector<HTMLElement>(".fx-vs-num")!;
      const s = Number(col.dataset.scale);
      // The number starts at the column's foot and rides up with the bar's top, on the same curve.
      const h = bar.offsetHeight;
      return together(
        ctx.animate(bar.firstElementChild!, [{ transform: "scaleY(0)" }, { transform: `scaleY(${s})` }], timing(ms, ease.inOut)),
        ctx.animate(num, [{ transform: `translateY(${h}px)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: `translateY(${h * (1 - s)}px)`, opacity: 1 }], timing(ms, ease.inOut)),
        countTo(ctx, num, 0, values[k], ms, format),
      );
    }),
  );
  cols.forEach((col, k) => col.classList.toggle("fx-win", values[k] === best));
}

const STACK: Tone[] = ["text-2", "muted", "line-3"];

// 6. One bar split into the parts of a whole. The parts fill left to right at one steady speed while the legend lights each in turn.
export function stackHtml(parts: { label: string; value: number; tone?: Tone }[], format: Format = whole) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const color = (p: { tone?: Tone }, k: number) => tone(p.tone ?? STACK[k % STACK.length]);
  const bar = parts.map((p, k) => `<span class="fx-split-part" data-v="${p.value}" style="flex-grow:${p.value};${color(p, k)}"><i></i></span>`).join("");
  const legend = parts.map((p, k) => `<span class="fx-split-key" style="${color(p, k)}"><i></i>${esc(p.label)}<b>${esc(format(p.value))}</b></span>`).join("");
  return `<div class="fx-split" data-total="${total}"><div class="fx-split-bar">${bar}</div><div class="fx-split-legend">${legend}</div></div>`;
}

export async function fillStack(ctx: Ctx, root: HTMLElement, ms = 1600) {
  const box = root.querySelector<HTMLElement>(".fx-split")!;
  const parts = all(box, ".fx-split-part");
  const keys = all(box, ".fx-split-key");
  const total = Number(box.dataset.total);
  reset([...parts.map((p) => p.firstElementChild!), ...keys]);
  // A key's fade runs beside the fills, so a short part never holds up the next one.
  const fades: Promise<void>[] = [];
  for (const [k, part] of parts.entries()) {
    fades.push(background(ctx.animate(keys[k], [{ opacity: 0.4 }, { opacity: 1 }], timing(300))));
    await ctx.animate(part.firstElementChild!, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], timing((Number(part.dataset.v) / total) * ms, "linear"));
  }
  await together(...fades);
}

// 7. Dots placed by x and y from 0 to 1 that pop in from left to right, as if the data were arriving.
export function scatterHtml(points: { x: number; y: number; tone?: Tone }[]) {
  const dot = (p: { x: number; y: number; tone?: Tone }) => {
    const [x, y] = [clamp01(p.x), clamp01(p.y)];
    return `<i class="fx-scatter-dot" data-x="${x}" style="left:${(x * 100).toFixed(2)}%;top:${((1 - y) * 100).toFixed(2)}%${p.tone ? `;${tone(p.tone)}` : ""}"></i>`;
  };
  return `<div class="fx-scatter"><div class="fx-scatter-area">${points.map(dot).join("")}</div></div>`;
}

export async function popScatter(ctx: Ctx, root: HTMLElement, ms = 1200) {
  const dots = all(root, ".fx-scatter-dot").sort((a, b) => Number(a.dataset.x) - Number(b.dataset.x));
  reset(dots);
  const gap = ms / Math.max(1, dots.length);
  await together(...dots.map((dot, k) => ctx.animate(dot, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "none" }], timing(360, ease.out, lag(k * gap)))));
}

// 8. A histogram that builds one sample at a time: each value drops into its bin and the bin steps up.
export const histogramHtml = (bins: string[]) =>
  `<div class="fx-hist">${bins.map((b) => `<div class="fx-hist-bin" data-n="0"><span class="fx-hist-col"><i></i></span><span class="fx-hist-label">${esc(b)}</span><span class="fx-hist-count">0</span></div>`).join("")}</div>`;

// samples are bin indexes. Counts carry over to the next call, and the tallest bin ends up filling its column.
export async function buildHistogram(ctx: Ctx, root: HTMLElement, samples: number[], ms = 260) {
  const box = root.querySelector<HTMLElement>(".fx-hist")!;
  const bins = all(box, ".fx-hist-bin");
  const fills = bins.map((b) => b.querySelector<HTMLElement>(".fx-hist-col i")!);
  const counts = bins.map((b) => Number(b.dataset.n));
  const end = [...counts];
  for (const s of samples) if (end[s] !== undefined) end[s]++;
  // The scale is fixed up front, so a bin never has to shrink while samples land.
  const max = Math.max(1, ...end);
  const height = (n: number) => `scaleY(${n / max})`;
  reset(fills);
  fills.forEach((fill, k) => {
    fill.style.transform = height(counts[k]);
  });
  const drop = make("i", "fx-hist-drop", "", box);
  const half = drop.offsetHeight / 2;
  try {
    for (const s of samples) {
      const bin = bins[s];
      if (!bin) continue;
      const col = center(bin.querySelector(".fx-hist-col")!, box);
      const top = col.y - col.h / 2;
      const from = { x: col.x, y: top - 12 };
      const to = { x: col.x, y: top + col.h * (1 - counts[s] / max) - half };
      await ctx.animate(drop, [{ transform: place(from), opacity: 0 }, { transform: place(from), opacity: 1, offset: 0.2 }, { transform: place(to), opacity: 1 }], timing(ms * 0.7, ease.inOut));
      counts[s]++;
      await ctx.animate(fills[s], [{ transform: height(counts[s] - 1) }, { transform: height(counts[s]) }], timing(ms * 0.3));
      fills[s].style.transform = height(counts[s]);
      bin.dataset.n = String(counts[s]);
      bin.querySelector(".fx-hist-count")!.textContent = String(counts[s]);
    }
  } finally {
    drop.remove();
  }
}

// 9. A ring that fills to a share of the whole, with the share counting up in the middle.
export function donutHtml(value = 0, format: Format = percent) {
  const v = clamp01(value);
  return `<div class="fx-donut" data-v="${v}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="fx-donut-track" cx="32" cy="32" r="27"/><circle class="fx-donut-arc" cx="32" cy="32" r="27" pathLength="1" style="stroke-dashoffset:${1 - v}"/></svg><span class="fx-donut-num">${esc(format(v))}</span></div>`;
}

// A second call fills or empties the ring from where it stands.
export async function fillDonut(ctx: Ctx, root: HTMLElement, value: number, ms = 1000, format: Format = percent) {
  const box = root.querySelector<HTMLElement>(".fx-donut")!;
  const arc = box.querySelector<SVGCircleElement>(".fx-donut-arc")!;
  const from = Number(box.dataset.v);
  const to = clamp01(value);
  reset([arc]);
  await together(
    ctx.animate(arc, [{ strokeDashoffset: 1 - from }, { strokeDashoffset: 1 - to }], timing(ms, ease.inOut)),
    countTo(ctx, box.querySelector<HTMLElement>(".fx-donut-num")!, from, to, ms, format),
  );
  arc.style.strokeDashoffset = String(1 - to);
  box.dataset.v = String(to);
  reset([arc]);
}

// 10. Columns rise at one steady speed past a limit line, and each turns red the moment it crosses.
export function thresholdHtml(values: number[], limit: number, label = "", max?: number) {
  const top = max || Math.max(limit * 1.25, ...values) || 1;
  return `<div class="fx-limit" data-limit="${clamp01(limit / top)}"><div class="fx-limit-plot">${values.map((v) => `<span class="fx-limit-col" data-v="${clamp01(v / top)}"><i></i></span>`).join("")}<span class="fx-limit-line" style="bottom:${(clamp01(limit / top) * 100).toFixed(2)}%">${label ? `<b>${esc(label)}</b>` : ""}</span></div></div>`;
}

// ms is the time a column takes to rise the full height. Linear, so every column crosses the line at the same speed.
export async function riseToLimit(ctx: Ctx, root: HTMLElement, ms = 1400) {
  const box = root.querySelector<HTMLElement>(".fx-limit")!;
  const limit = Number(box.dataset.limit);
  const cols = all(box, ".fx-limit-col");
  const fills = cols.map((c) => c.firstElementChild!);
  reset(fills);
  for (const col of cols) col.classList.remove("fx-over");
  const rise = (el: Element, a: number, b: number, delay = 0) => ctx.animate(el, [{ transform: `scaleY(${a})` }, { transform: `scaleY(${b})` }], timing(Math.abs(b - a) * ms, "linear", delay));
  await together(
    ...cols.map(async (col, k) => {
      const v = Number(col.dataset.v);
      if (v <= limit) return rise(fills[k], 0, v, lag(k * 120));
      await rise(fills[k], 0, limit, lag(k * 120));
      col.classList.add("fx-over");
      await rise(fills[k], limit, v);
    }),
  );
}
