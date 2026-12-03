// Shared plumbing for the fx illustration kit. Every fx piece follows the same contract:
//
// - Markup helpers return an HTML string and never touch the DOM.
// - Motion helpers take the step's ctx first, so Back cancels them mid-flight (see kit/runner).
// - Motion only animates transform and opacity, and reduced motion lands on the final frame.
// - Classes start with fx-, and the matching CSS sits in a file named after the category.
//   A lesson that uses any fx piece imports kit/fx/fx.css once.
import type { Ctx } from "../runner";
import { reducedMotion } from "../util";

export type { Ctx };
export type Point = { x: number; y: number; w: number; h: number };
// A point in root's coordinates, with a size when it was measured from an element.
export type XY = { x: number; y: number; w?: number; h?: number };
// A point, or an element that's measured against root when the motion starts.
export type Spot = Element | XY;

// The curves the site already uses, as strings WAAPI accepts (it can't read CSS variables).
export const ease = {
  out: "cubic-bezier(0.23, 1, 0.32, 1)",
  inOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  // Sine-like, so a moving chip stays readable at its fastest point.
  glide: "cubic-bezier(0.37, 0, 0.63, 1)",
} as const;

// The JS twin of ease.inOut (easeInOutCubic), so a value stepped by frames() keeps pace with a WAAPI move.
export const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export const HEX = "0123456789abcdef";
// One random hex digit, the noise text flickers through before it settles.
export const noise = () => HEX[(Math.random() * 16) | 0];
export const randomHex = (n: number) => Array.from({ length: n }, noise).join("");

// Default counter formats. A count in flight is fractional, so both round it.
export const whole = (n: number) => String(Math.round(n));
export const percent = (n: number) => `${Math.round(n * 100)}%`;

// Two decimals, so coordinates written into SVG markup stay short.
export const round2 = (v: number) => Math.round(v * 100) / 100;
// A point for SVG path data. One decimal keeps the markup short, and finer detail doesn't show.
export const xy = (p: { x: number; y: number }) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

// Center and size of el, relative to root's top-left corner.
export function center(el: Element, root: Element): Point {
  const r = el.getBoundingClientRect();
  const o = root.getBoundingClientRect();
  return { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top, w: r.width, h: r.height };
}

// Resolves a Spot to a point, measuring an element against root at the moment it's called.
export const spot = (s: Spot, root: Element): XY => (s instanceof Element ? center(s, root) : s);

// How far from a box's center a ray in direction (ux, uy) leaves the box.
export const reach = (w: number, h: number, ux: number, uy: number) => Math.min(ux ? w / 2 / Math.abs(ux) : Infinity, uy ? h / 2 / Math.abs(uy) : Infinity);

// Where a chip heading from a to b meets b's box, so it stops at a node's edge instead of on top of it.
export function touch(a: XY, b: XY, chip: HTMLElement): XY {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (!len) return b;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const d = Math.max(0, len - reach((b.w ?? 0) + chip.offsetWidth, (b.h ?? 0) + chip.offsetHeight, ux, uy) - 4);
  return { x: a.x + ux * d, y: a.y + uy * d };
}

// A transform that puts an absolutely positioned element's center on p.
export const place = (p: { x: number; y: number }, scale = 1, rotate = 0) =>
  `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${scale})${rotate ? ` rotate(${rotate}deg)` : ""}`;

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, html = "", parent?: Element) {
  const el = document.createElement(tag);
  el.className = cls;
  el.innerHTML = html;
  parent?.append(el);
  return el;
}

// make() for SVG, which needs its own namespace and takes every attribute as written.
export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

// querySelectorAll as an array, so the result can map and filter.
export const all = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => [...root.querySelectorAll<T>(sel)];

// Calls step(t) with t going 0 to 1 over ms, one frame every `every` ms, and always ends on step(1).
// For changes WAAPI can't tween, like text or counters.
export async function frames(ctx: Ctx, ms: number, step: (t: number) => void, every = 40) {
  if (!reducedMotion()) {
    const count = Math.max(1, Math.round(ms / every));
    for (let f = 1; f < count; f++) {
      await ctx.wait(every);
      step(f / count);
    }
    await ctx.wait(every);
  }
  step(1);
}

// Starts several ctx animations together and waits for all of them.
export const together = (...runs: Promise<void>[]) => Promise.all(runs).then(() => undefined);

// Starts a ctx run without awaiting it yet. A cancel that lands before the later await isn't reported as unhandled.
export function background(run: Promise<void>) {
  run.catch(() => undefined);
  return run;
}

// A WAAPI timing with fill forwards, so an element stays where its animation left it.
export const timing = (duration: number, easing: string = ease.out, delay = 0): KeyframeAnimationOptions => ({ duration, easing, delay, fill: "forwards" });

// timing, except the first frame also holds through the delay, so a staggered piece waits in its start state.
// Reduced motion drops the stagger, so everything lands at once.
export const held = (ms: number, easing: string = ease.out, delay = 0): KeyframeAnimationOptions => ({ ...timing(ms, easing, reducedMotion() ? 0 : delay), fill: "both" });

// For an element whose attributes or style already hold its end state. It only fills backwards, so nothing lingers
// to fight the next change. Reduced motion drops the delay, so everything lands at once.
export const into = (ms: number, delay = 0, easing: string = ease.out): KeyframeAnimationOptions => ({ duration: ms, delay: reducedMotion() ? 0 : delay, easing, fill: "backwards" });

// For a delay passed to timing(): ctx shortens durations under reduced motion but keeps delays, so staggers drop to zero here.
export const lag = (ms: number) => (reducedMotion() ? 0 : ms);

// Ends every animation on these elements once the markup holds the same state, so CSS owns them again.
export const release = (...els: Element[]) => els.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));

// Drops what an earlier run left on these elements, so a second run measures from the layout. Unlike release, CSS
// animations and transitions stay, so a piece inside a .reveal keeps its fade.
export function reset(els: Element[]) {
  for (const el of els) for (const a of el.getAnimations()) if (!(a instanceof CSSAnimation || a instanceof CSSTransition)) a.cancel();
}

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
