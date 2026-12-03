// fx compute: work being done. Gears turn, and items sort, filter, map, merge and stream. Styles in compute.css.
// Items travel between measured centers, so every piece works in whatever box it lands in.
import { svg, type IconName } from "../icons";
import { esc } from "../util";
import { type Ctx, type Point, all, center, clamp01, ease, lag, make, place, reset, timing, together, xy } from "./core";
import { countTo } from "./text";

// The transform that carries an element sitting at `from` onto `to`.
const shift = (from: Point, to: { x: number; y: number }) => `translate(${to.x - from.x}px, ${to.y - from.y}px)`;

// Every gear shares one tooth size, so any two of them mesh.
const MODULE = 6;
const TOOTH = [[-0.3, false], [-0.16, true], [0.16, true], [0.3, false]] as const;

function gearPath(teeth: number) {
  const pitch = (MODULE * teeth) / 2;
  const step = (Math.PI * 2) / teeth;
  const pts: string[] = [];
  for (let k = 0; k < teeth; k++) {
    for (const [at, tip] of TOOTH) {
      const a = (k + at) * step;
      const r = tip ? pitch + MODULE : pitch - 1.25 * MODULE;
      pts.push(xy({ x: Math.cos(a) * r, y: Math.sin(a) * r }));
    }
  }
  return `M${pts.join("L")}Z`;
}

// 1. A row of meshed gears. turnGears spins the first one, and each next gear turns the other way at its tooth ratio.
export function gearsHtml(teeth: number[] = [12, 8]) {
  const list = teeth.length ? teeth : [12];
  const outer = (n: number) => (MODULE * n) / 2 + MODULE;
  const h = Math.max(...list.map(outer)) + 2;
  let x = 0;
  let phase = 0;
  const gears = list.map((n, k) => {
    const step = 360 / n;
    if (k === 0) x = outer(n) + 2;
    else {
      const prev = list[k - 1];
      x += (MODULE * (prev + n)) / 2;
      // Turn this gear so a gap faces the tooth of the gear before it.
      phase = (((180 - step * (phase / (360 / prev) + 0.5)) % step) + step) % step;
    }
    const ratio = ((k % 2 ? -1 : 1) * list[0]) / n;
    // The outer group moves the gear's center to 0 0, so the inner one turns around it.
    return `<g transform="translate(${x} ${h})"><g class="fx-gear" data-phase="${phase.toFixed(2)}" data-ratio="${ratio}" style="transform:rotate(${phase.toFixed(2)}deg)"><path d="${gearPath(n)}"/><circle r="${(MODULE * n * 0.12).toFixed(1)}"/></g></g>`;
  });
  const w = x + outer(list[list.length - 1]) + 2;
  return `<svg class="fx-gears" viewBox="0 0 ${w} ${h * 2}" width="${w}" height="${h * 2}" aria-hidden="true">${gears.join("")}</svg>`;
}

// A second call carries on from where the gears stopped.
export async function turnGears(ctx: Ctx, root: HTMLElement, turns = 1, ms = 2400) {
  const box = root.querySelector<SVGSVGElement>(".fx-gears")!;
  const from = Number(box.dataset.turn ?? 0);
  const to = from + turns * 360;
  await together(
    ...all<SVGGElement>(box, ".fx-gear").map((g) => {
      const phase = Number(g.dataset.phase);
      const ratio = Number(g.dataset.ratio);
      const at = (deg: number) => ({ transform: `rotate(${phase + deg * ratio}deg)` });
      return ctx.animate(g, [at(from), at(to)], timing(ms, ease.inOut));
    }),
  );
  box.dataset.turn = String(to);
}

// Percent coordinates, so the funnel stretches to whatever width it gets.
const FUNNEL = `<svg class="fx-funnel-shape" aria-hidden="true"><line x1="2%" y1="0" x2="44%" y2="70%"/><line x1="98%" y1="0" x2="56%" y2="70%"/><line x1="44%" y1="70%" x2="44%" y2="100%"/><line x1="56%" y1="70%" x2="56%" y2="100%"/></svg>`;

// 2. Many items pour into a funnel and only the kept few come out the bottom: dedupe, top k, a rate limit.
// keep lists the indexes that survive, in the order they line up underneath.
export const funnelHtml = (items: string[], keep: number[]) =>
  `<div class="fx-funnel"><div class="fx-row">${items.map((t, k) => `<span class="fx-item"${keep.includes(k) ? ` data-keep="${keep.indexOf(k)}"` : ""}>${esc(t)}</span>`).join("")}</div>${FUNNEL}<div class="fx-row">${keep.map((k) => `<span class="fx-item fx-slot">${esc(items[k] ?? "")}</span>`).join("")}</div></div>`;

// Kept items end over their slots and the rest end faded at the neck.
export async function pourFunnel(ctx: Ctx, root: HTMLElement, ms = 900) {
  const box = root.querySelector<HTMLElement>(".fx-funnel")!;
  const [top, bottom] = all(box, ".fx-row");
  const items = all(top, ".fx-item");
  const slots = all(bottom, ".fx-item");
  reset(items);
  const shape = center(box.querySelector(".fx-funnel-shape")!, box);
  const neck = { x: shape.x, y: shape.y + shape.h / 2 };
  await together(
    ...items.map((item, k) => {
      const from = center(item, box);
      const into = shift(from, neck);
      const slot = slots[Number(item.dataset.keep)];
      if (!slot) return ctx.animate(item, [{ transform: "none", opacity: 1 }, { transform: `${into} scale(0.5)`, opacity: 0 }], timing(ms, ease.inOut, lag(k * 90)));
      // A kept item squeezes through the neck on its way to its slot.
      return ctx.animate(item, [{ transform: "none" }, { transform: `${into} scale(0.8)`, offset: 0.55 }, { transform: shift(from, center(slot, box)) }], timing(ms * 1.7, ease.inOut, lag(k * 90)));
    }),
  );
}

// 3. Bars of different heights that sort themselves. Selection sort, because its few long swaps are easy to follow.
export function sortBarsHtml(values: number[]) {
  const max = Math.max(1, ...values);
  return `<div class="fx-sort">${values.map((v) => `<div class="fx-sort-col" data-v="${v}"><span class="fx-sort-bar" style="--v:${(v / max).toFixed(3)}"></span><span class="fx-sort-num">${v}</span></div>`).join("")}</div>`;
}

function swapNodes(a: Element, b: Element) {
  const mark = document.createComment("");
  a.replaceWith(mark);
  b.replaceWith(a);
  mark.replaceWith(b);
}

export async function sortBars(ctx: Ctx, root: HTMLElement, ms = 700) {
  const row = root.querySelector<HTMLElement>(".fx-sort")!;
  const cols = all(row, ".fx-sort-col");
  reset(cols);
  for (const col of cols) col.classList.remove("fx-on", "fx-done");
  const value = (k: number) => Number(cols[k].dataset.v);
  for (let i = 0; i < cols.length; i++) {
    let min = i;
    for (let j = i + 1; j < cols.length; j++) if (value(j) < value(min)) min = j;
    const a = cols[i];
    const b = cols[min];
    a.classList.add("fx-on");
    b.classList.add("fx-on");
    await ctx.wait(ms * 0.4);
    if (a !== b) {
      const pa = center(a, row);
      const pb = center(b, row);
      await together(
        ctx.animate(a, [{ transform: "none" }, { transform: `translateX(${pb.x - pa.x}px)` }], timing(ms, ease.inOut)),
        ctx.animate(b, [{ transform: "none" }, { transform: `translateX(${pa.x - pb.x}px)` }], timing(ms, ease.inOut)),
      );
      // Swap them in the DOM too and drop the transforms, so the next measure starts from the real order.
      swapNodes(a, b);
      reset([a, b]);
      cols[i] = b;
      cols[min] = a;
    }
    a.classList.remove("fx-on");
    b.classList.remove("fx-on");
    cols[i].classList.add("fx-done");
  }
}

// 4. Items drop onto a mesh. The ones that pass fall through to the floor and the rest stay on top, dimmed: a filter.
export const sieveHtml = (items: { text: string; pass: boolean }[]) =>
  `<div class="fx-sieve"><div class="fx-row">${items.map((it) => `<span class="fx-item"${it.pass ? " data-pass" : ""}>${esc(it.text)}</span>`).join("")}</div><span class="fx-sieve-mesh"></span><span class="fx-sieve-floor"></span></div>`;

export async function runSieve(ctx: Ctx, root: HTMLElement, ms = 800) {
  const box = root.querySelector<HTMLElement>(".fx-sieve")!;
  const items = all(box, ".fx-item");
  reset(items);
  // How far down an item goes to rest on top of a line. Measured before anything moves.
  const drop = (item: HTMLElement, line: Element) => {
    const c = center(item, box);
    const l = center(line, box);
    return `translateY(${l.y - l.h / 2 - c.h / 2 - c.y}px)`;
  };
  const mesh = box.querySelector(".fx-sieve-mesh")!;
  const floor = box.querySelector(".fx-sieve-floor")!;
  const onMesh = items.map((item) => drop(item, mesh));
  const onFloor = items.map((item) => drop(item, floor));
  await together(...items.map((item, k) => ctx.animate(item, [{ transform: "none" }, { transform: onMesh[k] }], timing(ms, ease.inOut, lag(k * 80)))));
  await ctx.wait(300);
  await together(
    ...items.map((item, k) =>
      item.hasAttribute("data-pass")
        ? ctx.animate(item, [{ transform: onMesh[k] }, { transform: onFloor[k] }], timing(ms, ease.inOut))
        : ctx.animate(item, [{ opacity: 1 }, { opacity: 0.4 }], timing(ms)),
    ),
  );
}

// 5. Items go through a station one at a time and come out changed, each landing in its own row on the far side: a map.
export const stationHtml = (pairs: [input: string, output: string][], icon: IconName = "cog") =>
  `<div class="fx-station"><div class="fx-col">${pairs.map(([a, b]) => `<span class="fx-item" data-in="${esc(a)}" data-out="${esc(b)}">${esc(a)}</span>`).join("")}</div><span class="fx-station-ring"><svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="21"/><circle class="fx-station-arc" cx="23" cy="23" r="21" pathLength="1"/></svg>${svg(icon)}</span><div class="fx-col">${pairs.map(([, b]) => `<span class="fx-item fx-slot">${esc(b)}</span>`).join("")}</div></div>`;

export async function runStation(ctx: Ctx, root: HTMLElement, ms = 600) {
  const box = root.querySelector<HTMLElement>(".fx-station")!;
  const [inputs, outputs] = all(box, ".fx-col");
  const items = all(inputs, ".fx-item");
  const slots = all(outputs, ".fx-item");
  const ring = box.querySelector<HTMLElement>(".fx-station-ring")!;
  const arc = ring.querySelector(".fx-station-arc")!;
  reset([...items, arc]);
  for (const item of items) item.textContent = item.dataset.in ?? "";
  const mid = center(ring, box);
  for (const [k, item] of items.entries()) {
    const from = center(item, box);
    await ctx.animate(item, [{ transform: "none", opacity: 1 }, { transform: `${shift(from, mid)} scale(0.6)`, opacity: 0 }], timing(ms, ease.inOut));
    reset([arc]);
    await ctx.animate(arc, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing(ms * 0.7, "linear"));
    // The new text can change the item's width, so it's measured again before it leaves.
    item.textContent = item.dataset.out ?? "";
    reset([item]);
    const home = center(item, box);
    await ctx.animate(item, [{ transform: `${shift(home, mid)} scale(0.6)`, opacity: 0 }, { transform: shift(home, center(slots[k], box)), opacity: 1 }], timing(ms, ease.inOut));
  }
}

// 6. Items fold one at a time into a single running value: a sum, a merge, a reduce.
// Each step pairs an item with the running total once it's folded in.
export const reduceHtml = (steps: [item: string, total: string][], seed: string) =>
  `<div class="fx-reduce"><div class="fx-row">${steps.map(([item, total]) => `<span class="fx-item" data-total="${esc(total)}">${esc(item)}</span>`).join("")}</div><span class="fx-item fx-acc" data-seed="${esc(seed)}">${esc(seed)}</span></div>`;

export async function runReduce(ctx: Ctx, root: HTMLElement, ms = 700) {
  const box = root.querySelector<HTMLElement>(".fx-reduce")!;
  const items = all(box, ".fx-row .fx-item");
  const acc = box.querySelector<HTMLElement>(".fx-acc")!;
  reset([...items, acc]);
  acc.textContent = acc.dataset.seed ?? "";
  for (const item of items) {
    const into = shift(center(item, box), center(acc, box));
    await ctx.animate(item, [{ transform: "none", opacity: 1 }, { transform: `${into} scale(0.8)`, opacity: 1, offset: 0.8 }, { transform: `${into} scale(0.5)`, opacity: 0 }], timing(ms, ease.inOut));
    acc.textContent = item.dataset.total ?? "";
    await ctx.animate(acc, [{ transform: "none" }, { transform: "scale(1.12)", offset: 0.3 }, { transform: "none" }], timing(400));
  }
}

// 7. Workers side by side, each working through its own jobs. Every lane runs on one clock, so a short lane finishes first.
// A job's length is in units: its width on the track and its run time both follow it.
export function lanesHtml(lanes: { label: string; jobs: number[] }[]) {
  const longest = Math.max(1, ...lanes.map((l) => l.jobs.reduce((a, b) => a + b, 0)));
  const job = (units: number) => `<span class="fx-job" data-units="${units}" style="flex-basis:${((units / longest) * 100).toFixed(2)}%"><i></i></span>`;
  return `<div class="fx-lanes">${lanes.map((l) => `<div class="fx-lane"><span class="fx-lane-label">${esc(l.label)}</span><span class="fx-lane-track">${l.jobs.map(job).join("")}</span><span class="fx-lane-done">${svg("check")}</span></div>`).join("")}</div>`;
}

export async function runLanes(ctx: Ctx, root: HTMLElement, unitMs = 400) {
  const lanes = all(root, ".fx-lane");
  reset(lanes.flatMap((lane) => all(lane, ".fx-job i, .fx-lane-done")));
  await together(
    ...lanes.map(async (lane) => {
      // Linear, because a job's progress is steady work, not a gesture.
      for (const job of all(lane, ".fx-job")) await ctx.animate(job.firstElementChild!, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], timing(Number(job.dataset.units) * unitMs, "linear"));
      await ctx.animate(lane.querySelector(".fx-lane-done")!, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }], timing(300));
    }),
  );
}

// 8. A row of CPU cores, each a meter that fills to its load under a percent. A core near full turns amber.
export const coresHtml = (labels: string[]) =>
  `<div class="fx-cores">${labels.map((l) => `<div class="fx-core" data-load="0"><span class="fx-core-pct">0%</span><span class="fx-core-meter"><i></i></span><span class="fx-core-label">${esc(l)}</span></div>`).join("")}</div>`;

// loads go from 0 to 1, one per core. A second call moves every meter from where it stands.
export async function setCores(ctx: Ctx, root: HTMLElement, loads: number[], ms = 800) {
  await together(
    ...all(root, ".fx-core").map(async (core, k) => {
      const from = Number(core.dataset.load);
      const to = clamp01(loads[k] ?? from);
      const fill = (v: number) => ({ transform: `scaleY(${v})` });
      await together(
        ctx.animate(core.querySelector(".fx-core-meter i")!, [fill(from), fill(to)], timing(ms)),
        countTo(ctx, core.querySelector<HTMLElement>(".fx-core-pct")!, from * 100, to * 100, ms, (n) => `${Math.round(n)}%`),
      );
      core.dataset.load = String(to);
      core.classList.toggle("fx-hot", to >= 0.85);
    }),
  );
}

// 9. A check with two ways out. A dot leaves the check, the way it takes draws in behind it, and the other way dims.
export const branchHtml = (test: string, yes: string, no: string) =>
  `<div class="fx-branch"><span class="fx-item fx-branch-test">${esc(test)}</span><span class="fx-branch-fork" aria-hidden="true"></span><span class="fx-item fx-branch-way">${esc(yes)}</span><span class="fx-item fx-branch-way">${esc(no)}</span><svg class="fx-branch-lit" aria-hidden="true"><path pathLength="1"/></svg></div>`;

export async function takeBranch(ctx: Ctx, root: HTMLElement, yes: boolean, ms = 1400) {
  const box = root.querySelector<HTMLElement>(".fx-branch")!;
  const ways = all(box, ".fx-branch-way");
  const [way, other] = yes ? ways : [ways[1], ways[0]];
  const path = box.querySelector<SVGPathElement>(".fx-branch-lit path")!;
  reset([path, ...ways]);
  for (const w of ways) w.classList.remove("fx-taken");
  // Down from the check, along the fork's top edge, then down into the way it takes.
  const t = center(box.querySelector(".fx-branch-test")!, box);
  const f = center(box.querySelector(".fx-branch-fork")!, box);
  const o = center(way, box);
  const turn = f.y - f.h / 2;
  const pts = [
    { x: t.x, y: t.y + t.h / 2 },
    { x: t.x, y: turn },
    { x: o.x, y: turn },
    { x: o.x, y: o.y - o.h / 2 },
  ];
  path.setAttribute("d", `M${pts.map(xy).join("L")}`);
  // Keyframe offsets follow the length of each leg, so the dot keeps one speed round the corners.
  const legs = pts.map((p, k) => (k ? Math.hypot(p.x - pts[k - 1].x, p.y - pts[k - 1].y) : 0));
  const total = legs.reduce((a, b) => a + b, 0) || 1;
  let run = 0;
  const keys = pts.map((p, k) => {
    run += legs[k];
    return { transform: place(p), offset: run / total };
  });
  const dot = make("i", "fx-branch-dot", "", box);
  try {
    await together(ctx.animate(dot, keys, timing(ms, ease.glide)), ctx.animate(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing(ms, ease.glide)));
  } finally {
    dot.remove();
  }
  way.classList.add("fx-taken");
  await ctx.animate(other, [{ opacity: 1 }, { opacity: 0.35 }], timing(400));
}

// 10. Tokens arrive one at a time, each in its own box so the boundaries show, the way a model writes.
export const tokenStreamHtml = () => `<div class="fx-tokens"><span class="fx-caret" aria-hidden="true"></span></div>`;

// The tokens it adds are the end state. A second run clears the first run's tokens before it starts.
export async function emitTokens(ctx: Ctx, root: HTMLElement, tokens: string[], ms = 180) {
  const box = root.querySelector<HTMLElement>(".fx-tokens")!;
  const caret = box.querySelector(".fx-caret")!;
  box.querySelectorAll(".fx-token").forEach((t) => t.remove());
  // The caret blinks only while tokens are still coming.
  box.classList.add("fx-live");
  try {
    for (const text of tokens) {
      const token = make("span", "fx-token");
      token.textContent = text;
      caret.before(token);
      await ctx.animate(token, [{ opacity: 0, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }], timing(ms));
    }
  } finally {
    box.classList.remove("fx-live");
  }
}
