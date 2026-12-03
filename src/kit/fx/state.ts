// fx state: whether something is on, done, healthy or failing. Styles in state.css.
import { esc } from "../util";
import { type Ctx, center, clamp01, ease, into, make, place, timing, together } from "./core";

export type Tone = "idle" | "ok" | "bad" | "warn";

// 1. A status pill. On a swap the old pill fades up and away on top while the new one rises in, so the color change rides the crossfade.
export const pillHtml = (label: string, tone: Tone = "idle") => `<span class="fx-pill-wrap"><span class="fx-pill" data-tone="${tone}"><i></i><span>${esc(label)}</span></span></span>`;

export async function swapPill(ctx: Ctx, root: HTMLElement, label: string, tone: Tone) {
  const wrap = root.querySelector<HTMLElement>(".fx-pill-wrap")!;
  const pill = wrap.querySelector<HTMLElement>(".fx-pill:not(.fx-pill-ghost)")!;
  const ghost = pill.cloneNode(true) as HTMLElement;
  ghost.classList.add("fx-pill-ghost");
  wrap.append(ghost);
  pill.dataset.tone = tone;
  pill.lastElementChild!.textContent = label;
  try {
    await together(
      ctx.animate(ghost, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], timing(350, ease.inOut)),
      ctx.animate(pill, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], into(400, 100)),
    );
  } finally {
    ghost.remove();
  }
}

// 2. A check or cross stamped on: the stamp lands with a small overshoot, the ring draws, then the mark draws. It stays.
const stampSvg = (ok: boolean) =>
  `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" pathLength="1"/><path d="${ok ? "M13 20.5l5 5 9-10" : "M14.5 14.5l11 11M25.5 14.5l-11 11"}" pathLength="1"/></svg>`;
export const stampHtml = (ok: boolean | null = null) => `<span class="fx-verdict"${ok === null ? "" : ` data-ok="${ok}"`}>${ok === null ? "" : stampSvg(ok)}</span>`;

export async function stamp(ctx: Ctx, root: HTMLElement, ok: boolean) {
  const el = root.querySelector<HTMLElement>(".fx-verdict")!;
  el.dataset.ok = String(ok);
  el.innerHTML = stampSvg(ok);
  const draw = [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }];
  await together(
    ctx.animate(el, [{ opacity: 0, transform: "scale(1.4)" }, { opacity: 1, transform: "scale(0.94)", offset: 0.7 }, { opacity: 1, transform: "none" }], into(450)),
    ctx.animate(el.querySelector("circle")!, draw, into(450, 0, ease.inOut)),
    // It fills backwards through its delay, so the mark stays hidden until the ring is done.
    ctx.animate(el.querySelector("path")!, draw, into(350, 420, ease.inOut)),
  );
}

// 3. A segmented progress bar. Segments fill one after another to the right, and empty one after another back to the left.
export const segmentsHtml = (count: number, done = 0) =>
  `<div class="fx-segs" aria-hidden="true">${Array.from({ length: count }, (_, k) => `<span class="fx-seg"${k < done ? " data-on" : ""}><i></i></span>`).join("")}</div>`;

export async function fillSegments(ctx: Ctx, root: HTMLElement, to: number, each = 220) {
  const segs = [...root.querySelectorAll<HTMLElement>(".fx-seg")];
  const done = segs.filter((s) => s.hasAttribute("data-on")).length;
  const up = to > done;
  for (const seg of up ? segs.slice(done, to) : segs.slice(to, done).reverse()) {
    seg.toggleAttribute("data-on", up);
    await ctx.animate(seg.firstElementChild!, [{ transform: `scaleX(${up ? 0 : 1})` }, { transform: `scaleX(${up ? 1 : 0})` }], into(each, 0, ease.inOut));
  }
}

// 4. A traffic light. Only the lit lamp is at full strength, and a change dims the old lamp before the new one comes up.
export type Lamp = "red" | "amber" | "green";
const LAMPS: Lamp[] = ["red", "amber", "green"];
export const trafficHtml = (on: Lamp | null = null) => `<span class="fx-traffic" aria-hidden="true">${LAMPS.map((c) => `<i data-lamp="${c}"${c === on ? " data-on" : ""}></i>`).join("")}</span>`;

export async function setTraffic(ctx: Ctx, root: HTMLElement, to: Lamp | null) {
  const lamps = [...root.querySelectorAll<HTMLElement>(".fx-traffic i")];
  const was = lamps.find((l) => l.hasAttribute("data-on"));
  const next = lamps.find((l) => l.dataset.lamp === to);
  if (was === next) return;
  was?.removeAttribute("data-on");
  next?.toggleAttribute("data-on", true);
  await together(
    was ? ctx.animate(was, [{ opacity: 1 }, { opacity: 0.2 }], into(300)) : Promise.resolve(),
    next ? ctx.animate(next, [{ opacity: 0.2, transform: "scale(0.85)" }, { opacity: 1, transform: "none" }], into(400, 150)) : Promise.resolve(),
  );
}

// 5. A switch drawn as a picture, not a control (real toggles are ui-sdk components). The knob slides one knob width and the track fills.
export const switchHtml = (on = false) => `<span class="fx-switch"${on ? " data-on" : ""} aria-hidden="true"><i class="fx-switch-fill"></i><i class="fx-switch-knob"></i></span>`;

// Flips to `on`, or to the other side when it's left out.
export async function flipSwitch(ctx: Ctx, root: HTMLElement, on?: boolean) {
  const sw = root.querySelector<HTMLElement>(".fx-switch")!;
  const was = sw.hasAttribute("data-on");
  const to = on ?? !was;
  if (to === was) return;
  sw.toggleAttribute("data-on", to);
  const slide = ["none", "translateX(100%)"];
  await together(
    ctx.animate(sw.querySelector(".fx-switch-knob")!, [{ transform: slide[Number(was)] }, { transform: slide[Number(to)] }], into(300, 0, ease.inOut)),
    ctx.animate(sw.querySelector(".fx-switch-fill")!, [{ opacity: Number(was) }, { opacity: Number(to) }], into(300)),
  );
}

// 6. Step dots: the dots before the current one fill, and a ring slides to the current one by FLIP, measured from dot to dot.
export const stepDotsHtml = (count: number, at = 0) =>
  `<span class="fx-dots" aria-hidden="true">${Array.from({ length: count }, (_, k) => `<i${k < at ? " data-done" : ""}>${k === at ? '<b class="fx-dots-ring"></b>' : ""}</i>`).join("")}</span>`;

export async function moveDots(ctx: Ctx, root: HTMLElement, to: number) {
  const row = root.querySelector<HTMLElement>(".fx-dots")!;
  const dots = [...row.querySelectorAll<HTMLElement>("i")];
  const ring = row.querySelector<HTMLElement>(".fx-dots-ring")!;
  const from = dots.findIndex((d) => d.contains(ring));
  if (from === to || !dots[to]) return;
  const a = center(dots[from], row);
  const b = center(dots[to], row);
  dots[to].append(ring);
  dots.forEach((d, k) => d.toggleAttribute("data-done", k < to));
  await ctx.animate(ring, [{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)` }, { transform: "none" }], into(500, 0, ease.inOut));
}

// 7. A health bar. Damage drops the bar at once and a pale trail catches up a beat later, so the size of the loss stays readable.
const healthTone = (v: number): Tone => (v > 0.5 ? "ok" : v > 0.25 ? "warn" : "bad");
export function healthHtml(value = 1) {
  const v = clamp01(value);
  return `<div class="fx-health" data-value="${v}" data-tone="${healthTone(v)}" aria-hidden="true"><i class="fx-health-trail" style="transform:scaleX(${v})"></i><i class="fx-health-fill" style="transform:scaleX(${v})"></i></div>`;
}

export async function setHealth(ctx: Ctx, root: HTMLElement, value: number) {
  const bar = root.querySelector<HTMLElement>(".fx-health")!;
  const fill = bar.querySelector<HTMLElement>(".fx-health-fill")!;
  const trail = bar.querySelector<HTMLElement>(".fx-health-trail")!;
  const from = Number(bar.dataset.value);
  const to = clamp01(value);
  const scale = (v: number) => `scaleX(${v})`;
  bar.dataset.value = String(to);
  bar.dataset.tone = healthTone(to);
  fill.style.transform = scale(to);
  trail.style.transform = scale(to);
  await together(
    ctx.animate(fill, [{ transform: scale(from) }, { transform: scale(to) }], into(400)),
    // Healing moves both together. Only damage holds the trail back.
    ctx.animate(trail, [{ transform: scale(from) }, { transform: scale(to) }], into(600, to < from ? 350 : 0, ease.inOut)),
  );
}

// 8. A badge that pops onto the top right corner of `anchor`. root must be positioned, because the badge is placed inside it from measured centers.
// Calling it again for the same anchor swaps the text and pops it once more. The badge stays, and it's returned so the caller can remove it.
const badges = new WeakMap<Element, HTMLElement>();
export async function popBadge(ctx: Ctx, root: HTMLElement, anchor: Element, text: string) {
  const known = badges.get(anchor);
  const badge = known?.isConnected ? known : make("span", "fx-badge", "", root);
  badges.set(anchor, badge);
  const a = center(anchor, root);
  const corner = { x: a.x + a.w / 2, y: a.y - a.h / 2 };
  badge.textContent = text;
  badge.style.transform = place(corner);
  await ctx.animate(badge, [{ opacity: 0, transform: place(corner, 0.3) }, { opacity: 1, transform: place(corner, 1.15), offset: 0.6 }, { opacity: 1, transform: place(corner) }], into(450));
  return badge;
}

// 9. A small shake for a rejected input or a failed check. It adds to el's own transform, so it also works on a chip placed with place().
export async function shake(ctx: Ctx, el: Element, px = 6) {
  const steps = [0, -1, 1, -0.6, 0.6, -0.25, 0].map((k) => ({ transform: `translateX(${k * px}px)`, easing: ease.inOut }));
  await ctx.animate(el, steps, { ...into(450, 0, "linear"), composite: "add" });
}

// 10. A few dots burst out of `at` and fade, for a check that passed. root must be positioned. The dots are removed once they finish.
export async function burst(ctx: Ctx, root: HTMLElement, at: Element, count = 8) {
  const c = center(at, root);
  const r = Math.max(c.w, c.h) / 2;
  const dots = Array.from({ length: count }, () => make("i", "fx-burst", "", root));
  try {
    await together(
      ...dots.map((dot, k) => {
        // A little jitter on each angle, so the burst doesn't look stamped from a template.
        const angle = ((k + (Math.random() - 0.5) * 0.4) / count) * Math.PI * 2;
        const out = (d: number) => ({ x: c.x + Math.cos(angle) * d, y: c.y + Math.sin(angle) * d });
        return ctx.animate(dot, [{ opacity: 1, transform: place(out(r * 0.6), 0.6) }, { opacity: 1, transform: place(out(r + 14)), offset: 0.6 }, { opacity: 0, transform: place(out(r + 20), 0.3) }], timing(650));
      }),
    );
  } finally {
    dots.forEach((dot) => dot.remove());
  }
}
