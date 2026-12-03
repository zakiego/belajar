// fx note: marks that point at things, drawn like a pen on a notebook page. Styles in note.css.
// Each mark measures its target against root and draws into one overlay inside root.
// Marks stay as their end state, so a step can build on the last one, until clearNotes(root) wipes them.
import { esc, reducedMotion } from "../util";
import { type Ctx, type Point, background, center, ease, make, place, reach, timing, together, xy } from "./core";

// Pen colors, all tokens: chalk white, or a status color when the mark carries one.
export type Ink = "text" | "amber" | "red" | "green";
export type Side = "top" | "right" | "bottom" | "left";
type XY = { x: number; y: number };

const DRAW: Keyframe[] = [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }];
const fix = (n: number) => n.toFixed(1);
const tint = (el: HTMLElement, ink: Ink) => el.style.setProperty("--fx-ink", `var(--${ink})`);

// Marks are placed absolutely inside root, so a static root becomes relative.
function host(root: HTMLElement) {
  if (getComputedStyle(root).position === "static") root.style.position = "relative";
  return root;
}

// The one overlay per root that every lasting mark draws into.
const layer = (root: HTMLElement) => root.querySelector<HTMLElement>(":scope > .fx-notes") ?? make("div", "fx-notes", "", host(root));

// Removes every mark in root at once, for a step that starts from a clean picture.
export function clearNotes(root: HTMLElement) {
  root.querySelector(":scope > .fx-notes")?.remove();
}

// center() is relative to root's border box. The overlay starts inside the border and scrolls with root's content.
function at(el: Element, root: HTMLElement): Point {
  const p = center(el, root);
  return { ...p, x: p.x - root.clientLeft + root.scrollLeft, y: p.y - root.clientTop + root.scrollTop };
}

// Where a line from box a's center toward b leaves the box, pushed out by gap.
function edge(a: Point, b: XY, gap: number): XY {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const out = reach(a.w, a.h, ux, uy);
  const t = Number.isFinite(out) ? out + gap : 0;
  return { x: a.x + ux * t, y: a.y + uy * t };
}

// A random seeded by the target's size, so a mark drawn again on Back wobbles the same way.
function seeded(p: Point) {
  let s = (Math.round(p.w) * 73 + Math.round(p.h) * 7 + 1) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A smooth pen stroke through the points: Catmull-Rom, written as cubic curves.
function smooth(pts: XY[]) {
  let d = `M${xy(pts[0])}`;
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[k - 1] ?? pts[k];
    const p1 = pts[k];
    const p2 = pts[k + 1];
    const p3 = pts[k + 2] ?? p2;
    d += `C${xy({ x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 })} ${xy({ x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 })} ${xy(p2)}`;
  }
  return d;
}

// One svg per mark, spread over the whole overlay, so path coordinates are overlay pixels.
function sketch(root: HTMLElement, paths: string[], ink: Ink) {
  const overlay = layer(root);
  overlay.insertAdjacentHTML("beforeend", `<svg class="fx-ink" style="--fx-ink:var(--${ink})" aria-hidden="true">${paths.map((d) => `<path d="${d}" pathLength="1"/>`).join("")}</svg>`);
  return [...overlay.lastElementChild!.querySelectorAll("path")];
}

function label(root: HTMLElement, cls: string, text: string, ink: Ink) {
  const el = make("span", cls, esc(text), layer(root));
  tint(el, ink);
  return el;
}

const SPOT_PAD = 8;
const holeAt = (p: XY, sx: number, sy: number) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${sx}, ${sy})`;

// 1. Dims everything in root but the target. Called again, the bright hole slides over to the new target.
// The dim stays up until clearSpotlight fades it or clearNotes drops it.
export async function spotlight(ctx: Ctx, root: HTMLElement, target: Element, ms = 600) {
  const overlay = layer(root);
  const p = at(target, root);
  const w = p.w + SPOT_PAD * 2;
  const h = p.h + SPOT_PAD * 2;
  let spot = overlay.querySelector<HTMLElement>(":scope > .fx-spot");
  if (!spot) {
    spot = make("div", "fx-spot", `<i class="fx-spot-hole"></i>`);
    // First in the overlay, so marks drawn on the target stay above the dim.
    overlay.prepend(spot);
    const first = spot.firstElementChild as HTMLElement;
    // The hole keeps this first size and scales to fit later targets, so a move stays on transform.
    first.style.width = `${w}px`;
    first.style.height = `${h}px`;
    first.dataset.w = String(w);
    first.dataset.h = String(h);
    first.style.transform = holeAt(p, 1, 1);
  }
  const hole = spot.firstElementChild as HTMLElement;
  await together(
    ctx.animate(spot, [{ opacity: getComputedStyle(spot).opacity }, { opacity: 1 }], timing(ms)),
    ctx.animate(hole, [{ transform: getComputedStyle(hole).transform }, { transform: holeAt(p, w / Number(hole.dataset.w), h / Number(hole.dataset.h)) }], timing(ms, ease.inOut)),
  );
}

export async function clearSpotlight(ctx: Ctx, root: HTMLElement, ms = 400) {
  const spot = root.querySelector<HTMLElement>(":scope > .fx-notes > .fx-spot");
  if (!spot) return;
  try {
    await ctx.animate(spot, [{ opacity: getComputedStyle(spot).opacity }, { opacity: 0 }], timing(ms));
  } finally {
    spot.remove();
  }
}

// 2. A boxed label off to one side, with a pen line from a dot on the target out to it. dx and dy move the label from the target's center.
export async function callout(ctx: Ctx, root: HTMLElement, target: Element, text: string, opts: { dx?: number; dy?: number; ink?: Ink } = {}, ms = 600) {
  const { dx = 80, dy = -44, ink = "amber" } = opts;
  const t = at(target, root);
  const box = label(root, "fx-callout", text, ink);
  const l = { x: t.x + dx, y: t.y + dy, w: box.offsetWidth, h: box.offsetHeight };
  const from = edge(t, l, 3);
  const to = edge(l, t, 4);
  const dot = make("i", "fx-ink-dot", "", layer(root));
  tint(dot, ink);
  const [line] = sketch(root, [`M${xy(from)}L${xy(to)}`], ink);
  await ctx.animate(dot, [{ transform: place(from, 0) }, { transform: place(from) }], timing(200));
  await ctx.animate(line, DRAW, timing(ms, ease.inOut));
  await ctx.animate(box, [{ opacity: 0, transform: place(l, 0.96) }, { opacity: 1, transform: place(l) }], timing(300));
}

// 3. A pen line under the target, a little uneven and rising at the end, the way a hand underlines.
export async function underline(ctx: Ctx, root: HTMLElement, target: Element, opts: { ink?: Ink } = {}, ms = 600) {
  const t = at(target, root);
  const rand = seeded(t);
  const x0 = t.x - t.w / 2 - 2;
  const x1 = t.x + t.w / 2 + 2;
  const y = t.y + t.h / 2 + 3;
  const n = Math.max(3, Math.round(t.w / 28));
  const pts = Array.from({ length: n + 1 }, (_, k) => ({ x: x0 + ((x1 - x0) * k) / n, y: y + (rand() - 0.5) * 2 - (k / n) * 2 }));
  const [line] = sketch(root, [smooth(pts)], opts.ink ?? "amber");
  await ctx.animate(line, DRAW, timing(ms, ease.inOut));
}

// 4. A loose pen loop around the target that runs past where it started, like circling an answer.
export async function encircle(ctx: Ctx, root: HTMLElement, target: Element, opts: { ink?: Ink } = {}, ms = 900) {
  const t = at(target, root);
  const rand = seeded(t);
  const rx = t.w / 2 + 10;
  const ry = t.h / 2 + 8;
  const tilt = (rand() - 0.5) * 0.12;
  const start = -2.3 + (rand() - 0.5) * 0.4;
  const n = 28;
  const pts = Array.from({ length: n + 1 }, (_, k) => {
    const u = k / n;
    const a = start + (Math.PI * 2 + 0.55) * u;
    // Starts a little wide and ends a little tight, so the overshoot never retraces the start.
    const r = 1.05 - 0.09 * u + (rand() - 0.5) * 0.03;
    const x = Math.cos(a) * rx * r;
    const y = Math.sin(a) * ry * r;
    return { x: t.x + x * Math.cos(tilt) - y * Math.sin(tilt), y: t.y + x * Math.sin(tilt) + y * Math.cos(tilt) };
  });
  const [loop] = sketch(root, [smooth(pts)], opts.ink ?? "amber");
  await ctx.animate(loop, DRAW, timing(ms, ease.inOut));
}

// 5. A pen arrow that curves from one element to another, with the head drawn last. bend sets how far it bows, 0 for straight.
export async function drawArrow(ctx: Ctx, root: HTMLElement, from: Element, to: Element, opts: { bend?: number; ink?: Ink } = {}, ms = 800) {
  const { bend = 0.2, ink = "amber" } = opts;
  const a = at(from, root);
  const b = at(to, root);
  const s0 = edge(a, b, 6);
  const e0 = edge(b, a, 8);
  // The control point sits off the middle, square to the line, so the curve bows to one side.
  const c = { x: (s0.x + e0.x) / 2 - (e0.y - s0.y) * bend, y: (s0.y + e0.y) / 2 + (e0.x - s0.x) * bend };
  // Each end leaves its box toward the control point, so a bowed arrow starts and lands square to its curve.
  const s = edge(a, c, 6);
  const e = edge(b, c, 8);
  const dir = Math.atan2(e.y - c.y, e.x - c.x);
  const barb = (turn: number) => ({ x: e.x - Math.cos(dir + turn) * 10, y: e.y - Math.sin(dir + turn) * 10 });
  const [shaft, head] = sketch(root, [`M${xy(s)}Q${xy(c)} ${xy(e)}`, `M${xy(barb(0.45))}L${xy(e)}L${xy(barb(-0.45))}`], ink);
  await ctx.animate(shaft, DRAW, timing(ms, ease.inOut));
  await ctx.animate(head, DRAW, timing(Math.min(300, ms * 0.4)));
}

// 6. A curly brace along one side of a group of elements, with an optional note at its tip.
export async function bracket(ctx: Ctx, root: HTMLElement, items: Element[], text = "", opts: { side?: Side; ink?: Ink } = {}, ms = 700) {
  const { side = "right", ink = "amber" } = opts;
  if (!items.length) return;
  const boxes = items.map((el) => at(el, root));
  const left = Math.min(...boxes.map((b) => b.x - b.w / 2));
  const right = Math.max(...boxes.map((b) => b.x + b.w / 2));
  const top = Math.min(...boxes.map((b) => b.y - b.h / 2));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h / 2));
  const upright = side === "left" || side === "right";
  const out = side === "right" || side === "bottom" ? 1 : -1;
  const base = { right: right + 6, left: left - 6, bottom: bottom + 6, top: top - 6 }[side];
  const [a0, a1] = upright ? [top, bottom] : [left, right];
  const mid = (a0 + a1) / 2;
  const depth = Math.min(10, (a1 - a0) / 4);
  const half = depth / 2;
  // One brace drawn in (along the side, away from the group) terms, then turned to the side asked for.
  const pt = (along: number, away: number) => xy(upright ? { x: base + out * away, y: along } : { x: along, y: base + out * away });
  const d = `M${pt(a0, 0)}Q${pt(a0, half)} ${pt(a0 + half, half)}L${pt(mid - half, half)}Q${pt(mid, half)} ${pt(mid, depth)}Q${pt(mid, half)} ${pt(mid + half, half)}L${pt(a1 - half, half)}Q${pt(a1, half)} ${pt(a1, 0)}`;
  const [brace] = sketch(root, [d], ink);
  await ctx.animate(brace, DRAW, timing(ms, ease.inOut));
  if (!text) return;
  const note = label(root, "fx-note-label", text, ink);
  const reach = depth + 6 + (upright ? note.offsetWidth : note.offsetHeight) / 2;
  const c = upright ? { x: base + out * reach, y: mid } : { x: mid, y: base + out * reach };
  await ctx.animate(note, [{ opacity: 0, transform: place(c, 0.96) }, { opacity: 1, transform: place(c) }], timing(300));
}

// What a copy needs to look like its target once it's lifted out of its row and away from the rules that styled it there.
const LOOK = "display opacity font-family font-size font-weight font-style line-height letter-spacing font-variant-numeric white-space text-align color background-color box-shadow padding-top padding-right padding-bottom padding-left border-top-left-radius border-top-right-radius border-bottom-right-radius border-bottom-left-radius".split(" ");

// 7. A round lens above the target (or below it) showing it bigger, joined by a short stem to a frame around it, like zooming into one cell of a row.
// The lens shows a copy, so the real element and its row stay as they are.
export async function magnify(ctx: Ctx, root: HTMLElement, target: HTMLElement, opts: { zoom?: number; below?: boolean; ink?: Ink } = {}, ms = 600) {
  const { zoom = 2.2, below = false, ink = "amber" } = opts;
  const t = at(target, root);
  const size = Math.max(t.w, t.h) * zoom + 16;
  const copy = target.cloneNode(true) as HTMLElement;
  const look = getComputedStyle(target);
  for (const prop of LOOK) copy.style.setProperty(prop, look.getPropertyValue(prop));
  for (const el of [copy, ...copy.querySelectorAll("[id]")]) el.removeAttribute("id");
  copy.classList.add("fx-lens-copy");
  // Inline, because the copy keeps the target's classes and their rules could otherwise move it.
  Object.assign(copy.style, { position: "absolute", left: "50%", top: "50%", margin: "0", width: `${t.w}px`, height: `${t.h}px`, transform: `translate(-50%, -50%) scale(${zoom})` });
  const lens = make("div", "fx-lens", "", layer(root));
  tint(lens, ink);
  lens.style.width = `${size}px`;
  lens.style.height = `${size}px`;
  lens.append(copy);
  const sign = below ? 1 : -1;
  const c = { x: t.x, y: t.y + sign * (t.h / 2 + 14 + size / 2) };
  const r = 4;
  const [x0, y0, x1, y1] = [t.x - t.w / 2 - 3, t.y - t.h / 2 - 3, t.x + t.w / 2 + 3, t.y + t.h / 2 + 3];
  const frame = `M${fix(x0 + r)} ${fix(y0)}H${fix(x1 - r)}Q${fix(x1)} ${fix(y0)} ${fix(x1)} ${fix(y0 + r)}V${fix(y1 - r)}Q${fix(x1)} ${fix(y1)} ${fix(x1 - r)} ${fix(y1)}H${fix(x0 + r)}Q${fix(x0)} ${fix(y1)} ${fix(x0)} ${fix(y1 - r)}V${fix(y0 + r)}Q${fix(x0)} ${fix(y0)} ${fix(x0 + r)} ${fix(y0)}Z`;
  const stem = `M${xy({ x: t.x, y: t.y + sign * (t.h / 2 + 3) })}L${xy({ x: t.x, y: c.y - sign * (size / 2) })}`;
  const [ring, line] = sketch(root, [frame, stem], ink);
  await ctx.animate(ring, DRAW, timing(ms * 0.6, ease.inOut));
  await ctx.animate(line, DRAW, timing(ms * 0.4, ease.inOut));
  await ctx.animate(lens, [{ opacity: 0, transform: place(t, 0.4) }, { opacity: 1, transform: place(c) }], timing(ms, ease.out));
}

// 8. Rings that swell out from the target and fade, a "look here" that never covers it.
export async function pulse(ctx: Ctx, root: HTMLElement, target: Element, opts: { times?: number; ink?: Ink } = {}, ms = 900) {
  const { times = 2, ink = "amber" } = opts;
  const t = at(target, root);
  const ring = make("i", "fx-pulse", "", layer(root));
  tint(ring, ink);
  ring.style.width = `${t.w + 8}px`;
  ring.style.height = `${t.h + 8}px`;
  ring.style.borderRadius = `calc(${getComputedStyle(target).borderTopLeftRadius} + 4px)`;
  // Grows about 28px on the long side, whatever the target's size.
  const grow = Math.min(2.2, 1 + 28 / (Math.max(t.w, t.h) + 8));
  try {
    for (let k = 0; k < times; k++) await ctx.animate(ring, [{ opacity: 0.9, transform: place(t) }, { opacity: 0, transform: place(t, grow) }], timing(ms, ease.out));
  } finally {
    ring.remove();
  }
}

// The point a tag pins to on a box: its top center, or its bottom center for a tag that hangs below.
const tip = (b: Point, below: boolean) => ({ x: b.x, y: b.y + ((below ? 1 : -1) * b.h) / 2 });

// 9. A small tag on a stem, pinned to a point: the target's top center, or an x and y in root's space.
// below hangs the tag under the point instead.
export async function pinTag(ctx: Ctx, root: HTMLElement, target: Element | XY, text: string, opts: { below?: boolean; ink?: Ink } = {}, ms = 400) {
  const { below = false, ink = "amber" } = opts;
  const p = target instanceof Element ? tip(at(target, root), below) : target;
  const pin = make("div", below ? "fx-pin fx-below" : "fx-pin", `<span class="fx-pin-label">${esc(text)}</span><i class="fx-pin-stem"></i><i class="fx-pin-dot"></i>`, layer(root));
  tint(pin, ink);
  // The dot's center sits on the point, with the tag above it, or under it with below.
  pin.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, ${below ? "-3px" : "calc(-100% + 3px)"})`;
  const [tag, stem, dot] = [...pin.children];
  await ctx.animate(dot, [{ transform: "scale(0)" }, { transform: "none" }], timing(220));
  await ctx.animate(stem, [{ transform: "scaleY(0)" }, { transform: "none" }], timing(220));
  await ctx.animate(tag, [{ opacity: 0, transform: `translateY(${below ? -4 : 4}px)` }, { opacity: 1, transform: "none" }], timing(ms));
}

// 10. Moves el onto a target and leaves fading outlines along the way, so the eye can follow a quick move.
// el ends on the target (the move fills forwards), and the outlines are gone once it lands.
export async function ghostMove(ctx: Ctx, root: HTMLElement, el: HTMLElement, to: Element | XY, opts: { ghosts?: number } = {}, ms = 900) {
  const count = reducedMotion() ? 0 : (opts.ghosts ?? 4);
  host(root);
  const a = at(el, root);
  const b = to instanceof Element ? at(to, root) : to;
  const look = getComputedStyle(el);
  // Keeps any transform el already has and adds the move on top of it.
  const rest = look.transform === "none" ? "" : ` ${look.transform}`;
  const radius = look.borderTopLeftRadius;
  const made: HTMLElement[] = [];
  const fades: Promise<void>[] = [];
  const move = ctx.animate(el, [{ transform: `translate(0px, 0px)${rest}` }, { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px)${rest}` }], timing(ms, ease.inOut));
  const trail = async () => {
    for (let k = 0; k < count; k++) {
      await ctx.wait(ms / (count + 1));
      const p = at(el, root);
      // First in root, so the moving element paints over its own trail.
      const ghost = make("i", "fx-ghost");
      root.prepend(ghost);
      made.push(ghost);
      ghost.style.width = `${p.w}px`;
      ghost.style.height = `${p.h}px`;
      ghost.style.borderRadius = radius;
      fades.push(background(ctx.animate(ghost, [{ opacity: 0.6, transform: place(p) }, { opacity: 0, transform: place(p) }], timing(700))));
    }
  };
  try {
    await together(move, trail());
    await together(...fades);
  } finally {
    for (const ghost of made) ghost.remove();
  }
}
