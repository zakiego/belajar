// fx packet: chips that travel between spots. Styles in packet.css.
// A spot is a point in root's coordinates, or an element that's measured against root when the motion starts.
// Moving chips park at root's top-left and move by transform alone, so root must be a positioned element.
import { svg, type IconName } from "../icons";
import { esc } from "../util";
import { type Ctx, type Spot, type XY, ease, held, lerp, make, place, spot, timing, together, touch } from "./core";

export type { Spot, XY };
export type Status = "" | "ok" | "bad" | "warn";
export type ChipOpts = { tone?: Status; icon?: IconName; ms?: number };

const between = (a: XY, b: XY, t: number): XY => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const chipBody = (text: string, icon?: IconName) => `${icon ? svg(icon) : ""}${esc(text)}`;

// A chip that sits still in the layout, like the ones in a queue lane.
export const chipHtml = (text: string, tone: Status = "", icon?: IconName) => `<span class="fx-chip"${tone ? ` data-tone="${tone}"` : ""}>${chipBody(text, icon)}</span>`;

// A moving chip, added to root and hidden until a motion fades it in. Every motion here removes its chips when it ends or is cancelled.
export function spawnChip(root: Element, text: string, o: ChipOpts = {}) {
  const chip = make("span", "fx-chip fx-fly", chipBody(text, o.icon), root);
  if (o.tone) chip.dataset.tone = o.tone;
  return chip;
}

// One whole trip, the way flow.move does it: fade in at a, travel, fade out at b.
const trip = (a: XY, b: XY): Keyframe[] => [
  { transform: place(a), opacity: 0 },
  { transform: place(a), opacity: 1, offset: 0.1 },
  { transform: place(b), opacity: 1, offset: 0.9 },
  { transform: place(b), opacity: 0 },
];

// 1. A chip fades in at `from`, glides to `to` and fades out there. flow.move for any two spots, in any direction.
export async function glide(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot, text: string, o: ChipOpts = {}) {
  const a = spot(from, root);
  const b = spot(to, root);
  const chip = spawnChip(root, text, o);
  try {
    await ctx.animate(chip, trip(a, b), timing(o.ms ?? 2400, ease.glide));
  } finally {
    chip.remove();
  }
}

export type TapPath = { from: Spot; tap: Spot; to: Spot; sink: Spot };

// 2. A chip rides from `from` to `to` and eases through `tap`, where an amber copy peels off down to `sink`.
// The original carries on as if nothing happened, which is the point of a wiretap.
export async function wiretap(ctx: Ctx, root: HTMLElement, path: TapPath, text: string, o: ChipOpts = {}) {
  const [a, t, b, s] = [path.from, path.tap, path.to, path.sink].map((p) => spot(p, root));
  const ms = o.ms ?? 2600;
  // The time splits by distance, so both sides of the tap go by at the same average pace.
  const near = Math.hypot(t.x - a.x, t.y - a.y);
  const share = near / (near + Math.hypot(b.x - t.x, b.y - t.y) || 1);
  const chip = spawnChip(root, text, o);
  const copy = spawnChip(root, text, { ...o, tone: "warn" });
  try {
    await ctx.animate(chip, [{ transform: place(a), opacity: 0 }, { transform: place(a), opacity: 1, offset: 0.15 }, { transform: place(t), opacity: 1 }], timing(Math.max(500, ms * share), ease.glide));
    await together(
      ctx.animate(chip, [{ transform: place(t), opacity: 1 }, { transform: place(b), opacity: 1, offset: 0.85 }, { transform: place(b), opacity: 0 }], timing(Math.max(500, ms * (1 - share)), ease.glide)),
      ctx.animate(copy, [{ transform: place(t, 0.9), opacity: 0 }, { transform: place(s), opacity: 1, offset: 0.8 }, { transform: place(s), opacity: 0 }], held(1100, ease.out, 120)),
    );
  } finally {
    chip.remove();
    copy.remove();
  }
}

// 3. A chip heads for `to`, stops at its edge, turns red and slides back to `from`. A rejected request.
export async function bounce(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot, text: string, o: ChipOpts = {}) {
  const a = spot(from, root);
  const chip = spawnChip(root, text, o);
  const hit = touch(a, spot(to, root), chip);
  const ms = o.ms ?? 2400;
  try {
    await ctx.animate(chip, [{ transform: place(a), opacity: 0 }, { transform: place(a), opacity: 1, offset: 0.2 }, { transform: place(hit), opacity: 1 }], timing(ms / 2, ease.glide));
    chip.dataset.tone = "bad";
    // A short recoil, so the turn reads as being pushed back.
    await ctx.animate(chip, [{ transform: place(hit) }, { transform: place(hit, 1.12) }, { transform: place(hit) }], timing(280, ease.out));
    await ctx.animate(chip, [{ transform: place(hit), opacity: 1 }, { transform: place(a), opacity: 1, offset: 0.8 }, { transform: place(a), opacity: 0 }], timing(ms / 2, ease.inOut));
  } finally {
    chip.remove();
  }
}

// 4. A chip sets off for `to` and is lost on the way: past `at` of the distance it sags, tilts and fades, and nothing arrives.
export async function lose(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot, text: string, o: ChipOpts & { at?: number } = {}) {
  const a = spot(from, root);
  const b = spot(to, root);
  const gone = between(a, b, o.at ?? 0.55);
  const fall = { x: lerp(gone.x, b.x, 0.1), y: gone.y + 26 };
  const chip = spawnChip(root, text, o);
  try {
    // Easing per keyframe: the chip speeds up into the loss and is still moving when it drops, so it never stops first.
    await ctx.animate(
      chip,
      [
        { transform: place(a), opacity: 0, easing: ease.out },
        { transform: place(a), opacity: 1, offset: 0.12, easing: "cubic-bezier(0.12, 0, 0.39, 0)" },
        { transform: place(gone), opacity: 1, offset: 0.62, easing: "cubic-bezier(0.33, 1, 0.68, 1)" },
        { transform: place(fall, 0.92, 14), opacity: 0 },
      ],
      timing(o.ms ?? 2400, "linear"),
    );
  } finally {
    chip.remove();
  }
}

// 5. A lane with its exit on the right. enqueue slides a chip in at the back, into the first free slot from the right,
// and dequeue sends the front chip out and moves every other one up a slot. Chips stay in their slots, so a step
// rebuilds the lane with queueHtml.
export const queueHtml = (slots: number, items: string[] = []) =>
  `<div class="fx-queue">${Array.from({ length: slots }, (_, k) => `<span class="fx-queue-slot">${k < items.length ? chipHtml(items[k]) : ""}</span>`).join("")}</div>`;

const slotsIn = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".fx-queue-slot")];

// Resolves false when the lane is full, so the lesson decides what a full queue does.
export async function enqueue(ctx: Ctx, root: HTMLElement, text: string, tone: Status = "") {
  const slot = slotsIn(root).find((s) => !s.firstElementChild);
  if (!slot) return false;
  slot.insertAdjacentHTML("beforeend", chipHtml(text, tone));
  const chip = slot.lastElementChild!;
  // It enters from just past the lane's back end, measured, so the lane can be any width.
  const dx = root.querySelector(".fx-queue")!.getBoundingClientRect().left - chip.getBoundingClientRect().right;
  try {
    await ctx.animate(chip, [{ transform: `translateX(${dx}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], timing(800, ease.out));
  } catch (e) {
    chip.remove();
    throw e;
  }
  return true;
}

// Resolves the text that left, or null when the lane was empty.
export async function dequeue(ctx: Ctx, root: HTMLElement) {
  const slots = slotsIn(root);
  const head = slots[0]?.firstElementChild;
  if (!head) return null;
  await ctx.animate(head, [{ transform: "none", opacity: 1 }, { transform: "translateX(28px)", opacity: 0 }], timing(450, ease.inOut));
  head.remove();
  // Each chip moves into the slot ahead, then plays back from where it was (FLIP), so only transform animates.
  const moves: Promise<void>[] = [];
  for (let k = 1; k < slots.length; k++) {
    const chip = slots[k].firstElementChild;
    if (!chip) break;
    const was = chip.getBoundingClientRect().left;
    slots[k - 1].append(chip);
    moves.push(ctx.animate(chip, [{ transform: `translateX(${was - chip.getBoundingClientRect().left}px)` }, { transform: "none" }], held(550, ease.inOut, (k - 1) * 50)));
  }
  await together(...moves);
  return head.textContent;
}

// 6. Chips ride from `from` to `to` one behind another, like the segments of one message.
export async function train(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot, texts: string[], o: ChipOpts & { gap?: number } = {}) {
  const a = spot(from, root);
  const b = spot(to, root);
  const chips = texts.map((text) => spawnChip(root, text, o));
  try {
    // Linear, so the spacing between chips holds all the way.
    await together(...chips.map((chip, k) => ctx.animate(chip, trip(a, b), held(o.ms ?? 2400, "linear", k * (o.gap ?? 320)))));
  } finally {
    chips.forEach((chip) => chip.remove());
  }
}

// 7. One chip breaks into its parts, the parts travel apart and land out of order, then join back into the whole at `to`.
export async function fragment(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot, parts: string[], o: ChipOpts & { spread?: number } = {}) {
  const a = spot(from, root);
  const b = spot(to, root);
  const ms = o.ms ?? 2000;
  const lane = (p: XY, k: number) => ({ x: p.x, y: p.y + (k - (parts.length - 1) / 2) * (o.spread ?? 24) });
  // Each part takes its own time, the way real fragments arrive.
  const pace = [1, 0.84, 0.93, 0.78, 0.9];
  const whole = spawnChip(root, parts.join(""), o);
  const pieces = parts.map((part) => spawnChip(root, part, o));
  try {
    await ctx.animate(whole, [{ transform: place(a), opacity: 0 }, { transform: place(a), opacity: 1 }], timing(300));
    await together(
      ctx.animate(whole, [{ opacity: 1 }, { opacity: 0 }], timing(300)),
      ...pieces.map((piece, k) => ctx.animate(piece, [{ transform: place(a), opacity: 0 }, { transform: place(lane(a, k)), opacity: 1 }], timing(450))),
    );
    await together(...pieces.map((piece, k) => ctx.animate(piece, [{ transform: place(lane(a, k)) }, { transform: place(lane(b, k)) }], timing(ms * pace[k % pace.length], ease.glide))));
    await together(
      ...pieces.map((piece, k) => ctx.animate(piece, [{ transform: place(lane(b, k)), opacity: 1 }, { transform: place(b), opacity: 0 }], timing(450, ease.inOut))),
      ctx.animate(whole, [{ transform: place(b), opacity: 0 }, { transform: place(b), opacity: 1 }], held(450, ease.inOut, 150)),
    );
    await ctx.animate(whole, [{ opacity: 1 }, { opacity: 0 }], held(400, ease.out, 600));
  } finally {
    whole.remove();
    pieces.forEach((piece) => piece.remove());
  }
}

// 8. One chip becomes a copy for every target, and the copies fan out together. A broadcast, or a write to every replica.
export async function broadcast(ctx: Ctx, root: HTMLElement, from: Spot, targets: Spot[], text: string, o: ChipOpts = {}) {
  const a = spot(from, root);
  const ends = targets.map((t) => spot(t, root));
  const chips = ends.map(() => spawnChip(root, text, o));
  try {
    await together(...chips.map((chip, k) => ctx.animate(chip, trip(a, ends[k]), timing(o.ms ?? 2400, ease.glide))));
  } finally {
    chips.forEach((chip) => chip.remove());
  }
}

// Points along a curve from a to b that bows `lift` px to the left of travel, which is up for a left-to-right trip.
function arc(a: XY, b: XY, lift: number, steps = 16): XY[] {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // A quadratic curve only gets halfway to its control point, hence the 2.
  const c = { x: (a.x + b.x) / 2 + ((b.y - a.y) / len) * 2 * lift, y: (a.y + b.y) / 2 - ((b.x - a.x) / len) * 2 * lift };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return { x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y };
  });
}

// Visible keyframes through the points, spread evenly between two offsets.
const follow = (points: XY[], from: number, to: number): Keyframe[] => points.map((p, i) => ({ transform: place(p), opacity: 1, offset: from + ((to - from) * i) / (points.length - 1) }));

export type RetryOpts = ChipOpts & { fails?: number; backoff?: number; lift?: number };

// 9. Each failed attempt stalls halfway, turns red and drops. The wait doubles every time (backoff), and every retry
// flies a higher arc, so the attempts stay apart on screen.
export async function retry(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot, text: string, o: RetryOpts = {}) {
  const a = spot(from, root);
  const b = spot(to, root);
  const fails = o.fails ?? 2;
  const ms = o.ms ?? 1600;
  for (let k = 0; k <= fails; k++) {
    const points = arc(a, b, (o.lift ?? 26) * k);
    const chip = spawnChip(root, text, o);
    try {
      if (k === fails) {
        await ctx.animate(chip, [{ transform: place(a), opacity: 0 }, ...follow(points, 0.1, 0.9), { transform: place(b), opacity: 0 }], timing(ms, ease.glide));
      } else {
        const half = points.slice(0, Math.ceil(points.length / 2));
        const lost = half[half.length - 1];
        await ctx.animate(chip, [{ transform: place(a), opacity: 0 }, ...follow(half, 0.15, 1)], timing(ms / 2, ease.glide));
        chip.dataset.tone = "bad";
        await ctx.animate(chip, [{ transform: place(lost), opacity: 1 }, { transform: place({ x: lost.x, y: lost.y + 22 }, 0.92, 12), opacity: 0 }], timing(500, ease.inOut));
      }
    } finally {
      chip.remove();
    }
    if (k < fails) await ctx.wait((o.backoff ?? 400) * 2 ** k);
  }
}

// 10. Chips ping-pong between `a` and `b`, one leg per label, like SYN, SYN-ACK, ACK.
export async function handshake(ctx: Ctx, root: HTMLElement, a: Spot, b: Spot, labels: string[], o: ChipOpts = {}) {
  const p = spot(a, root);
  const q = spot(b, root);
  const ms = o.ms ?? 1800;
  const chips = labels.map((label) => spawnChip(root, label, o));
  try {
    // Each leg sets off as the one before fades out on the same spot, so the turn reads as one chip bouncing back.
    await together(...chips.map((chip, k) => ctx.animate(chip, k % 2 ? trip(q, p) : trip(p, q), held(ms, ease.glide, k * ms * 0.9))));
  } finally {
    chips.forEach((chip) => chip.remove());
  }
}
