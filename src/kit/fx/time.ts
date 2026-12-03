// fx time: clocks, countdowns and timelines, for anything about time going by. Styles in time.css.
import { esc, reducedMotion } from "../util";
import { type Ctx, center, ease, frames, inOut, into, make, round2, timing, together, whole } from "./core";

// 1. A year counter. Each year slides up out of a clipped box, and the last few ticks slow down so the eye can land on the final year.
export const yearRollHtml = (year: number) => `<span class="fx-year"><span>${year}</span></span>`;

// The newest year stays as the counter's only child.
export async function rollYears(ctx: Ctx, root: HTMLElement, to: number, tickMs = 110) {
  const box = root.querySelector<HTMLElement>(".fx-year")!;
  let shown = box.lastElementChild as HTMLElement;
  const from = Number(shown.textContent);
  const dir = Math.sign(to - from);
  if (!dir) return;
  if (reducedMotion()) {
    shown.textContent = String(to);
    return;
  }
  for (let year = from + dir; year !== to + dir; year += dir) {
    const ms = tickMs + Math.max(0, 3 - Math.abs(to - year)) * 90;
    const next = make("span", "", String(year), box);
    try {
      await together(
        ctx.animate(shown, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateY(${-70 * dir}%)` }], timing(ms)),
        ctx.animate(next, [{ opacity: 0, transform: `translateY(${70 * dir}%)` }, { opacity: 1, transform: "none" }], into(ms)),
      );
    } finally {
      shown.remove();
    }
    shown = next;
  }
}

// 2. A clock face. The hand sweeps forward at a steady rate, and a wedge behind it shows how much of a turn the sweep covered.
export function clockHtml(turn = 0) {
  const ticks = Array.from({ length: 12 }, (_, k) => {
    const a = (k * Math.PI) / 6;
    const r = k % 3 ? 38 : 35;
    return `<line x1="${round2(50 + r * Math.sin(a))}" y1="${round2(50 - r * Math.cos(a))}" x2="${round2(50 + 42 * Math.sin(a))}" y2="${round2(50 - 42 * Math.cos(a))}"/>`;
  }).join("");
  return `<svg class="fx-clock" viewBox="0 0 100 100" data-turn="${turn}" aria-hidden="true"><circle class="fx-clock-face" cx="50" cy="50" r="46"/><g class="fx-clock-ticks">${ticks}</g><circle class="fx-clock-arc" cx="50" cy="50" r="21" pathLength="1"/><g class="fx-clock-hand" style="transform:rotate(${turn * 360}deg)"><line x1="50" y1="56" x2="50" y2="14"/></g><circle class="fx-clock-pin" cx="50" cy="50" r="3"/></svg>`;
}

// Sweeps the hand `turns` forward (1 is a full turn). The wedge starts where the hand was and stays until the next sweep.
export async function sweepClock(ctx: Ctx, root: HTMLElement, turns: number, ms = 1600) {
  const clock = root.querySelector<SVGSVGElement>(".fx-clock")!;
  const hand = clock.querySelector<SVGGElement>(".fx-clock-hand")!;
  const arc = clock.querySelector<SVGCircleElement>(".fx-clock-arc")!;
  const by = Math.abs(turns);
  const from = Number(clock.dataset.turn) * 360;
  const to = from + by * 360;
  const left = String(1 - Math.min(1, by));
  clock.dataset.turn = String(to / 360);
  hand.style.transform = `rotate(${to}deg)`;
  arc.style.transform = `rotate(${from - 90}deg)`;
  arc.style.strokeDashoffset = left;
  // A clock runs at one speed, so both move linearly and the wedge fills during the first turn only.
  await together(
    ctx.animate(hand, [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], into(ms, 0, "linear")),
    ctx.animate(arc, [{ strokeDashoffset: 1 }, { strokeDashoffset: left }], into(ms / Math.max(1, by), 0, "linear")),
  );
}

// 3. A timeline from 0 to `span` with labeled marks. The pin scrubs to a value and every mark it passes lights up.
export const timelineHtml = (span: number, marks: { at: number; label: string }[], value = 0, format = whole) =>
  `<div class="fx-timeline" data-span="${span}" data-value="${value}"><div class="fx-timeline-axis"></div>${marks
    .map((m) => `<span class="fx-timeline-mark"${m.at <= value ? " data-past" : ""} data-at="${m.at}" style="left:${(m.at / span) * 100}%"><i></i><b>${esc(m.label)}</b></span>`)
    .join("")}<span class="fx-timeline-pin" style="left:${(value / span) * 100}%"><span class="fx-timeline-now">${esc(format(value))}</span></span></div>`;

// The pin moves by FLIP: its left jumps to the end once, then a transform plays it there from where it was measured.
export async function scrubTo(ctx: Ctx, root: HTMLElement, value: number, ms = 1200, format = whole) {
  const line = root.querySelector<HTMLElement>(".fx-timeline")!;
  const pin = line.querySelector<HTMLElement>(".fx-timeline-pin")!;
  const now = pin.querySelector<HTMLElement>(".fx-timeline-now")!;
  const marks = [...line.querySelectorAll<HTMLElement>(".fx-timeline-mark")];
  const span = Number(line.dataset.span);
  const from = Number(line.dataset.value);
  const was = center(pin, line).x;
  line.dataset.value = String(value);
  pin.style.left = `${(value / span) * 100}%`;
  const dx = was - center(pin, line).x;
  await together(
    ctx.animate(pin, [{ transform: `translateX(${dx}px)` }, { transform: "none" }], into(ms, 0, ease.inOut)),
    frames(ctx, ms, (t) => {
      const v = from + (value - from) * inOut(t);
      now.textContent = format(v);
      marks.forEach((m) => m.toggleAttribute("data-past", Number(m.dataset.at) <= v));
    }),
  );
}

// 4. A countdown: the number ticks down once a beat while the ring drains with it, and it turns red at zero.
export const countdownHtml = (from: number, left = from) =>
  `<span class="fx-countdown"${left <= 0 ? " data-done" : ""} data-from="${from}" data-left="${left}"><svg viewBox="0 0 48 48" aria-hidden="true"><circle class="fx-countdown-track" cx="24" cy="24" r="21"/><circle class="fx-countdown-arc" cx="24" cy="24" r="21" pathLength="1" style="stroke-dashoffset:${round2(1 - left / from)}"/></svg><b>${left}</b></span>`;

export async function countDown(ctx: Ctx, root: HTMLElement, beatMs = 1000) {
  const box = root.querySelector<HTMLElement>(".fx-countdown")!;
  const arc = box.querySelector<SVGCircleElement>(".fx-countdown-arc")!;
  const num = box.querySelector<HTMLElement>("b")!;
  const from = Number(box.dataset.from);
  const left = Number(box.dataset.left);
  if (left <= 0) return;
  box.dataset.left = "0";
  arc.style.strokeDashoffset = "1";
  // Each number's pop runs inside the next beat's wait, so the pops never stretch the beat.
  const ticks = async () => {
    let pop: Promise<void> = Promise.resolve();
    for (let n = left - 1; n >= 0; n--) {
      await together(ctx.wait(beatMs), pop);
      num.textContent = String(n);
      pop = ctx.animate(num, [{ opacity: 0.4, transform: "scale(1.25)" }, { opacity: 1, transform: "none" }], into(300));
    }
    await pop;
  };
  await together(ctx.animate(arc, [{ strokeDashoffset: 1 - left / from }, { strokeDashoffset: 1 }], into(left * beatMs, 0, "linear")), ticks());
  box.toggleAttribute("data-done", true);
}

// 5. A TTL bar that drains to nothing. It turns amber near the end and red once it expires.
const ttlState = (left: number) => (left <= 0 ? "expired" : left < 0.3 ? "low" : "live");
export const ttlHtml = (left = 1) => `<div class="fx-ttl" data-state="${ttlState(left)}" data-left="${left}" aria-hidden="true"><i style="transform:scaleX(${left})"></i></div>`;

// Drains what's left over `ms` (a full bar's time). onTick gets the share left, 0 to 1, so a lesson can print its own countdown.
export async function drainTtl(ctx: Ctx, root: HTMLElement, ms = 3000, onTick?: (left: number) => void) {
  const bar = root.querySelector<HTMLElement>(".fx-ttl")!;
  const fill = bar.querySelector<HTMLElement>("i")!;
  const from = Number(bar.dataset.left);
  bar.dataset.left = "0";
  fill.style.transform = "scaleX(0)";
  await together(
    ctx.animate(fill, [{ transform: `scaleX(${from})` }, { transform: "scaleX(0)" }], into(ms * from, 0, "linear")),
    frames(ctx, ms * from, (t) => {
      const left = from * (1 - t);
      bar.dataset.state = ttlState(left);
      onTick?.(left);
    }),
  );
  await ctx.animate(bar, [{ opacity: 0.4 }, { opacity: 1 }], into(300));
}

// 6. A sandglass. The top cone shrinks into the neck while the pile below grows, and an empty glass turns over before it pours again.
export const sandglassHtml = (done = false) =>
  `<svg class="fx-sand" viewBox="0 0 60 90"${done ? " data-done" : ""} aria-hidden="true"><g class="fx-sand-body"><path class="fx-sand-top" d="M18 14H42L30 41Z"${done ? ' style="transform:scale(0)"' : ""}/><path class="fx-sand-pile" d="M18 76H42L30 49Z"${done ? "" : ' style="transform:scale(0)"'}/><line class="fx-sand-stream" x1="30" y1="41" x2="30" y2="76"/><path class="fx-sand-glass" d="M14 8H46L32 45L46 82H14L28 45Z"/><path class="fx-sand-cap" d="M10 6H50M10 84H50"/></g></svg>`;

// Ends with all the sand at the bottom.
export async function pourSandglass(ctx: Ctx, root: HTMLElement, ms = 2400) {
  const glass = root.querySelector<SVGSVGElement>(".fx-sand")!;
  const body = glass.querySelector<SVGGElement>(".fx-sand-body")!;
  const top = glass.querySelector<SVGPathElement>(".fx-sand-top")!;
  const pile = glass.querySelector<SVGPathElement>(".fx-sand-pile")!;
  if (glass.hasAttribute("data-done")) {
    body.style.transform = "rotate(180deg)";
    await ctx.animate(body, [{ transform: "none" }, { transform: "rotate(180deg)" }], into(800, 0, ease.inOut));
    // The glass is symmetric, so after a half turn the full pile looks exactly like a full top: swap them and drop the turn in one frame.
    body.style.transform = "";
    top.style.transform = "";
    pile.style.transform = "scale(0)";
  }
  glass.toggleAttribute("data-done", true);
  top.style.transform = "scale(0)";
  pile.style.transform = "";
  await together(
    ctx.animate(top, [{ transform: "none" }, { transform: "scale(0)" }], into(ms, 0, "linear")),
    ctx.animate(pile, [{ transform: "scale(0)" }, { transform: "none" }], into(ms, 0, "linear")),
    ctx.animate(glass.querySelector(".fx-sand-stream")!, [{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1, offset: 0.96 }, { opacity: 0 }], into(ms, 0, "linear")),
  );
}

// 7. A metronome: the arm swings side to side, and each beat lands with a pulse at the pivot.
export const metronomeHtml = () =>
  `<svg class="fx-metro" viewBox="0 0 80 90" aria-hidden="true"><path class="fx-metro-body" d="M20 84H60L49 10H31Z"/><circle class="fx-metro-pulse" cx="40" cy="74" r="6"/><g class="fx-metro-arm"><line x1="40" y1="74" x2="40" y2="16"/><rect x="35" y="30" width="10" height="7" rx="1.5"/></g><circle class="fx-metro-pivot" cx="40" cy="74" r="2.5"/></svg>`;

// Swings `beats` times, then settles back in the middle. onBeat runs as each beat lands, so a lesson can count them.
export async function tickMetronome(ctx: Ctx, root: HTMLElement, beats: number, beatMs = 700, onBeat?: (beat: number) => void) {
  const metro = root.querySelector<SVGSVGElement>(".fx-metro")!;
  const arm = metro.querySelector<SVGGElement>(".fx-metro-arm")!;
  const pulse = metro.querySelector<SVGCircleElement>(".fx-metro-pulse")!;
  const swing = (from: number, to: number, ms: number) => {
    arm.style.transform = `rotate(${to}deg)`;
    return ctx.animate(arm, [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], into(ms, 0, ease.inOut));
  };
  let at = 0;
  // Each pulse runs during the next swing, so the beat keeps its pace.
  let ring: Promise<void> = Promise.resolve();
  for (let beat = 1; beat <= beats; beat++) {
    const to = beat % 2 ? 24 : -24;
    // From the middle it's half the arc, so half the time.
    await together(swing(at, to, at ? beatMs : beatMs / 2), ring);
    at = to;
    onBeat?.(beat);
    ring = ctx.animate(pulse, [{ opacity: 0.8, transform: "scale(1)" }, { opacity: 0, transform: "scale(3)" }], into(600));
  }
  await together(swing(at, 0, beatMs / 2), ring);
}

// 8. A tear-off calendar. Each flip lifts the top page away on its top edge and shows the next date under it.
export const calendarHtml = (big: string, small = "") => `<div class="fx-cal"><div class="fx-cal-page"><span class="fx-cal-small">${esc(small)}</span><b class="fx-cal-big">${esc(big)}</b></div></div>`;

// The page underneath takes the new date right away. A copy of the old page is the leaf that flips off, and it's removed after.
export async function flipCalendar(ctx: Ctx, root: HTMLElement, big: string, small?: string, ms = 600) {
  const cal = root.querySelector<HTMLElement>(".fx-cal")!;
  const page = cal.querySelector<HTMLElement>(".fx-cal-page:not(.fx-cal-leaf)")!;
  const leaf = page.cloneNode(true) as HTMLElement;
  leaf.classList.add("fx-cal-leaf");
  cal.append(leaf);
  page.querySelector(".fx-cal-big")!.textContent = big;
  if (small !== undefined) page.querySelector(".fx-cal-small")!.textContent = small;
  try {
    await ctx.animate(leaf, [{ opacity: 1, transform: "perspective(500px) rotateX(0deg)" }, { opacity: 0, transform: "perspective(500px) rotateX(100deg)" }], timing(ms, ease.inOut));
  } finally {
    leaf.remove();
  }
}

// 9. A latency ruler: each stop sits as far along as its delay. A pulse runs out at one steady speed, so a far stop visibly takes longer.
const msLabel = (n: number) => `${Math.round(n)} ms`;
export function latencyHtml(stops: { label: string; ms: number }[], format = msLabel) {
  const max = Math.max(...stops.map((s) => s.ms));
  return `<div class="fx-lat" data-max="${max}"><span class="fx-lat-read"></span><div class="fx-lat-axis"><i class="fx-lat-fill"></i><span class="fx-lat-pulse"></span></div>${stops
    .map((s) => `<span class="fx-lat-stop" data-ms="${s.ms}" style="left:${(s.ms / max) * 100}%;--at:${s.ms / max}"><span><b>${esc(s.label)}</b><i>${esc(format(s.ms))}</i></span></span>`)
    .join("")}</div>`;
}

// Sends the pulse to stop `index`, and back when `round` is set. Real delays are too short to watch, so they play `slow` times slower, still in proportion.
export async function sendLatency(ctx: Ctx, root: HTMLElement, index: number, round = false, slow = 25, format = msLabel) {
  const lat = root.querySelector<HTMLElement>(".fx-lat")!;
  const stop = lat.querySelectorAll<HTMLElement>(".fx-lat-stop")[index];
  const axis = lat.querySelector<HTMLElement>(".fx-lat-axis")!;
  const fill = axis.querySelector<HTMLElement>(".fx-lat-fill")!;
  const pulse = axis.querySelector<HTMLElement>(".fx-lat-pulse")!;
  const read = lat.querySelector<HTMLElement>(".fx-lat-read")!;
  const ms = Number(stop.dataset.ms);
  const x = ms / Number(lat.dataset.max);
  const w = center(axis, lat).w;
  const run = Math.min(3000, Math.max(400, ms * slow));
  const leg = (a: number, b: number, base: number) =>
    together(
      ctx.animate(pulse, [{ opacity: 1, transform: `translateX(${a * w}px)` }, { opacity: 1, transform: `translateX(${b * w}px)` }], timing(run, "linear")),
      frames(ctx, run, (t) => {
        read.textContent = format(base + ms * t);
      }),
    );
  lat.querySelectorAll(".fx-lat-stop[data-on]").forEach((s) => s.removeAttribute("data-on"));
  fill.style.transform = `scaleX(${x})`;
  await together(leg(0, x, 0), ctx.animate(fill, [{ transform: "scaleX(0)" }, { transform: `scaleX(${x})` }], into(run, 0, "linear")));
  stop.toggleAttribute("data-on", true);
  if (round) await leg(x, 0, ms);
  await ctx.animate(pulse, [{ opacity: 1 }, { opacity: 0 }], timing(250));
}

// 10. Gantt bars on one time axis. A playhead sweeps across at a steady rate and each bar grows while the playhead is inside it.
type Task = { label: string; start: number; end: number };
// Every bar is the whole lane, moved and scaled into place, so only transform animates.
const barAt = (start: number, end: number, span: number, grown: number) => `translateX(${(start / span) * 100}%) scaleX(${((end - start) / span) * grown})`;

export const ganttHtml = (tasks: Task[], span: number, grown = false) =>
  `<div class="fx-gantt" data-span="${span}">${tasks
    .map((t) => `<div class="fx-gantt-row"><span class="fx-gantt-label">${esc(t.label)}</span><span class="fx-gantt-lane"><i class="fx-gantt-bar" data-start="${t.start}" data-end="${t.end}" style="transform:${barAt(t.start, t.end, span, grown ? 1 : 0)}"></i></span></div>`)
    .join("")}<span class="fx-gantt-head"></span></div>`;

export async function growGantt(ctx: Ctx, root: HTMLElement, ms = 3000) {
  const chart = root.querySelector<HTMLElement>(".fx-gantt")!;
  const span = Number(chart.dataset.span);
  const head = chart.querySelector<HTMLElement>(".fx-gantt-head")!;
  const lane = center(chart.querySelector(".fx-gantt-lane")!, chart);
  const at = (t: number) => `translateX(${lane.x - lane.w / 2 + t * lane.w}px)`;
  await together(
    ctx.animate(head, [{ opacity: 1, transform: at(0) }, { opacity: 1, transform: at(1) }], timing(ms, "linear")),
    ...[...chart.querySelectorAll<HTMLElement>(".fx-gantt-bar")].map((bar) => {
      const start = Number(bar.dataset.start);
      const end = Number(bar.dataset.end);
      bar.style.transform = barAt(start, end, span, 1);
      return ctx.animate(bar, [{ transform: barAt(start, end, span, 0) }, { transform: barAt(start, end, span, 1) }], into(((end - start) / span) * ms, (start / span) * ms, "linear"));
    }),
  );
  await ctx.animate(head, [{ opacity: 1 }, { opacity: 0 }], timing(300));
}
