// fx crypto: locks, keys, seals and the bit tricks behind them. Styles in crypto.css.
// Pieces that hold a state (sealed, landed, broken) keep it in a data attribute, so a step can render either side
// with the markup helper, and a cancelled motion falls back to the state it started from.
import { svg, type IconName } from "../icons";
import { esc, short } from "../util";
import { type Ctx, center, ease, frames, held, make, noise, place, release, timing, together } from "./core";
import { chipHtml, type Status } from "./packet";

// The lock icon from kit/icons, written out so it can stand open: the shackle's right leg then stops short of the body.
const padlock = (open: boolean) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="${open ? "M7 11V7a5 5 0 0 1 9.9-1" : "M7 11V7a5 5 0 0 1 10 0v4"}"/></svg>`;

// 1. A status badge with a locked face and an open face in one spot. setLock rolls the old face up and out as the new
// one rolls in, so the badge never changes size.
export const lockBadgeHtml = (lockedText: string, openText: string, locked = true) =>
  `<span class="fx-lock-badge" data-locked="${locked}"><span class="fx-lock-badge-face" data-face="locked"${locked ? "" : ' aria-hidden="true"'}>${padlock(false)}${esc(lockedText)}</span><span class="fx-lock-badge-face" data-face="open"${locked ? ' aria-hidden="true"' : ""}>${padlock(true)}${esc(openText)}</span></span>`;

export async function setLock(ctx: Ctx, root: HTMLElement, locked: boolean, ms = 450) {
  const badge = root.querySelector<HTMLElement>(".fx-lock-badge")!;
  if (badge.dataset.locked === String(locked)) return;
  const face = (name: string) => badge.querySelector<HTMLElement>(`[data-face="${name}"]`)!;
  const out = face(locked ? "open" : "locked");
  const into = face(locked ? "locked" : "open");
  await together(
    ctx.animate(out, [{ transform: "none", opacity: 1 }, { transform: "translateY(-100%)", opacity: 0 }], timing(ms, ease.inOut)),
    ctx.animate(into, [{ transform: "translateY(100%)", opacity: 0 }, { transform: "none", opacity: 1 }], timing(ms, ease.inOut)),
  );
  badge.dataset.locked = String(locked);
  out.setAttribute("aria-hidden", "true");
  into.removeAttribute("aria-hidden");
  release(out, into);
}

// 2. An envelope closes over any content (HTML): the pocket slides up from below, the flap folds down, and a wax dot
// seals it. openEnvelope plays it backwards.
export const envelopeHtml = (content: string, sealed = false) =>
  `<div class="fx-env"${sealed ? " data-sealed" : ""}><div class="fx-env-content">${content}</div><span class="fx-env-pocket" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100 50 50 100 100" vector-effect="non-scaling-stroke"/></svg></span><svg class="fx-env-flap" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 50 50 100 0" vector-effect="non-scaling-stroke"/></svg><span class="fx-env-wax" aria-hidden="true"></span></div>`;

function envelopeParts(root: HTMLElement) {
  const env = root.querySelector<HTMLElement>(".fx-env")!;
  return {
    env,
    pocket: env.querySelector<HTMLElement>(".fx-env-pocket")!,
    flap: env.querySelector<SVGSVGElement>(".fx-env-flap")!,
    wax: env.querySelector<HTMLElement>(".fx-env-wax")!,
  };
}

export async function sealEnvelope(ctx: Ctx, root: HTMLElement, ms = 1500) {
  const { env, pocket, flap, wax } = envelopeParts(root);
  if (env.hasAttribute("data-sealed")) return;
  try {
    await ctx.animate(pocket, [{ transform: "translateY(101%)" }, { transform: "none" }], timing(ms * 0.45, ease.inOut));
    await ctx.animate(flap, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], timing(ms * 0.3, ease.inOut));
    await ctx.animate(wax, [{ transform: "scale(0)" }, { transform: "scale(1.25)", offset: 0.6 }, { transform: "scale(1)" }], timing(ms * 0.25));
  } catch (e) {
    release(pocket, flap, wax);
    throw e;
  }
  env.toggleAttribute("data-sealed", true);
  release(pocket, flap, wax);
}

export async function openEnvelope(ctx: Ctx, root: HTMLElement, ms = 1200) {
  const { env, pocket, flap, wax } = envelopeParts(root);
  if (!env.hasAttribute("data-sealed")) return;
  try {
    await ctx.animate(wax, [{ transform: "scale(1)" }, { transform: "scale(0)" }], timing(ms * 0.2, ease.inOut));
    await ctx.animate(flap, [{ transform: "scaleY(1)" }, { transform: "scaleY(0)" }], timing(ms * 0.35, ease.inOut));
    await ctx.animate(pocket, [{ transform: "none" }, { transform: "translateY(101%)" }], timing(ms * 0.45, ease.inOut));
  } catch (e) {
    release(pocket, flap, wax);
    throw e;
  }
  env.removeAttribute("data-sealed");
  release(pocket, flap, wax);
}

// 3. A key pair: the public key you hand out (green) and the private key you keep (amber), joined by a short line,
// each with an optional value. The cards rise in one after the other.
export type KeyPairText = { publicLabel: string; privateLabel: string; publicValue?: string; privateValue?: string };

const keyCard = (side: "public" | "private", label: string, value: string | undefined, delay: number) =>
  `<div class="fx-key" data-side="${side}" style="--d:${delay}ms">${svg("key")}<span class="fx-key-text"><span class="fx-key-label">${esc(label)}</span>${value ? `<code class="fx-key-value">${esc(value)}</code>` : ""}</span></div>`;

export const keyPairHtml = (t: KeyPairText) =>
  `<div class="fx-keypair">${keyCard("public", t.publicLabel, t.publicValue, 0)}<span class="fx-keypair-link" aria-hidden="true"></span>${keyCard("private", t.privateLabel, t.privateValue, 160)}</div>`;

// 4. Two colors flow together into a third, the way two secrets mix into one shared secret. The inputs stay where
// they are, and copies of them do the moving.
export type Paint = "green" | "red" | "amber" | "text-2" | "muted";
export type PaintText = { a?: string; b?: string; mix?: string };

const paintDrop = (side: "a" | "b" | "mix", label = "") => `<span class="fx-paint-drop" data-side="${side}"><i></i>${label ? `<span>${esc(label)}</span>` : ""}</span>`;

export const paintMixHtml = (a: Paint, b: Paint, text: PaintText = {}, mixed = false) =>
  `<div class="fx-paint"${mixed ? " data-mixed" : ""} style="--fx-a:var(--${a});--fx-b:var(--${b})">${paintDrop("a", text.a)}${paintDrop("mix", text.mix)}${paintDrop("b", text.b)}</div>`;

export async function mixPaints(ctx: Ctx, root: HTMLElement, ms = 1600) {
  const box = root.querySelector<HTMLElement>(".fx-paint")!;
  if (box.hasAttribute("data-mixed")) return;
  const blob = (side: string) => box.querySelector<HTMLElement>(`[data-side="${side}"] i`)!;
  const result = box.querySelector<HTMLElement>('[data-side="mix"]')!;
  const to = center(blob("mix"), box);
  const copies = ["a", "b"].map((side) => {
    const from = center(blob(side), box);
    const el = make("i", "fx-paint-copy", "", box);
    el.dataset.side = side;
    el.style.width = `${from.w}px`;
    el.style.height = `${from.h}px`;
    return { el, from };
  });
  try {
    await together(
      ...copies.map(({ el, from }) => ctx.animate(el, [{ transform: place(from), opacity: 1 }, { transform: place(to, 0.85), opacity: 1, offset: 0.7 }, { transform: place(to, 0.85), opacity: 0 }], timing(ms, ease.inOut))),
      ctx.animate(result, [{ transform: "scale(0.6)", opacity: 0 }, { transform: "none", opacity: 1 }], held(ms * 0.4, ease.out, ms * 0.6)),
    );
  } finally {
    copies.forEach(({ el }) => el.remove());
  }
  box.toggleAttribute("data-mixed", true);
  release(result);
}

// 5. A stamp drops onto any content (HTML) and lands at a slight angle with a ring of ink, like a seal of approval.
export type StampOpts = { tone?: Status; icon?: IconName; landed?: boolean };

export const stampedHtml = (content: string, text: string, o: StampOpts = {}) =>
  `<div class="fx-stamped"${o.landed ? " data-landed" : ""}><div class="fx-stamped-content">${content}</div><span class="fx-stamp"${o.tone ? ` data-tone="${o.tone}"` : ""}>${svg(o.icon ?? "check")}${esc(text)}<span class="fx-stamp-ink" aria-hidden="true"></span></span></div>`;

export async function landStamp(ctx: Ctx, root: HTMLElement, ms = 650) {
  const box = root.querySelector<HTMLElement>(".fx-stamped")!;
  if (box.hasAttribute("data-landed")) return;
  const stamp = box.querySelector<HTMLElement>(".fx-stamp")!;
  // It speeds up as it falls and stops hard, so it reads as pressed on rather than faded in.
  await ctx.animate(
    stamp,
    [
      { transform: "scale(1.8) rotate(-16deg)", opacity: 0, easing: "cubic-bezier(0.5, 0, 0.75, 0)" },
      { transform: "scale(0.94) rotate(-8deg)", opacity: 1, offset: 0.75, easing: ease.out },
      { transform: "scale(1) rotate(-8deg)", opacity: 1 },
    ],
    timing(ms, "linear"),
  );
  box.toggleAttribute("data-landed", true);
  release(stamp);
  await ctx.animate(stamp.querySelector(".fx-stamp-ink")!, [{ transform: "scale(0.92)", opacity: 0.7 }, { transform: "scale(1.4)", opacity: 0 }], timing(600));
}

// 6. A hash as a blender: any input drops in, the blade spins, and the same number of hex digits comes out every
// time. The lesson passes the real digest, so the demo never fakes the math.
export const blenderHtml = (width = 16) =>
  `<div class="fx-blend"><span class="fx-blend-in"></span><span class="fx-blend-jar"><svg class="fx-blend-blade" viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="21"/><path d="M23 2a21 21 0 0 1 21 21"/></svg>${svg("hash")}</span><span class="fx-blend-out">${"<i>·</i>".repeat(width)}</span></div>`;

export async function blendHash(ctx: Ctx, root: HTMLElement, input: string, digest: string, ms = 1200) {
  const box = root.querySelector<HTMLElement>(".fx-blend")!;
  const slot = box.querySelector<HTMLElement>(".fx-blend-in")!;
  const blade = box.querySelector<SVGSVGElement>(".fx-blend-blade")!;
  const cells = [...box.querySelectorAll<HTMLElement>(".fx-blend-out i")];
  const out = digest.slice(0, cells.length).padEnd(cells.length, "0");
  const empty = () => cells.forEach((c) => (c.textContent = "·"));
  slot.innerHTML = chipHtml(short(input, 24));
  empty();
  const chip = slot.firstElementChild!;
  const fall = center(blade, box).y - center(chip, box).y;
  try {
    await ctx.animate(chip, [{ transform: "translateY(-6px)", opacity: 0 }, { transform: "none", opacity: 1 }], timing(400));
    await together(
      ctx.animate(chip, [{ transform: "none", opacity: 1 }, { transform: `translateY(${fall}px) scale(0.4)`, opacity: 0 }], timing(700, ease.inOut)),
      ctx.animate(blade, [{ transform: "rotate(0deg)" }, { transform: "rotate(720deg)" }], held(ms, ease.inOut, 300)),
      // The digits settle as the blade slows, left to right, with a little noise just ahead of the edge.
      ctx.wait(300 + ms * 0.6).then(() =>
        frames(ctx, 900, (t) => {
          const edge = t * (cells.length + 3);
          cells.forEach((c, k) => (c.textContent = k < edge - 3 ? out[k] : k < edge ? noise() : "·"));
        }),
      ),
    );
  } catch (e) {
    empty();
    throw e;
  } finally {
    slot.textContent = "";
  }
}

// 7. A padlock that gets broken: it shakes, a crack runs down its body, and the shackle springs open.
export const padlockHtml = (broken = false) =>
  `<span class="fx-crack"${broken ? " data-broken" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="fx-crack-shackle" d="M7 11V7a5 5 0 0 1 10 0v4"/><rect width="18" height="11" x="3" y="11" rx="2"/><path class="fx-crack-line" d="M12.5 11 11 14l2.5 2.5-2 2.5 1 3" pathLength="1"/></svg></span>`;

export async function crackPadlock(ctx: Ctx, root: HTMLElement) {
  const lock = root.querySelector<HTMLElement>(".fx-crack")!;
  if (lock.hasAttribute("data-broken")) return;
  const body = lock.querySelector("svg")!;
  const line = lock.querySelector(".fx-crack-line")!;
  const shackle = lock.querySelector(".fx-crack-shackle")!;
  try {
    await ctx.animate(body, [{ transform: "none" }, { transform: "translateX(-2px) rotate(-4deg)" }, { transform: "translateX(2px) rotate(4deg)" }, { transform: "translateX(-1px) rotate(-2deg)" }, { transform: "none" }], timing(520, ease.inOut));
    await ctx.animate(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing(500, ease.inOut));
    await ctx.animate(shackle, [{ transform: "translateY(0) rotate(0deg)" }, { transform: "translateY(-2.5px) rotate(0deg)", offset: 0.35 }, { transform: "translateY(-2.5px) rotate(-24deg)" }], timing(650));
  } catch (e) {
    release(line, shackle);
    throw e;
  }
  lock.toggleAttribute("data-broken", true);
  release(line, shackle);
}

// 8. XOR as rows of bits: each column of a and b drops into the result row, which is 1 wherever the two differ.
// Labels are optional, one per row.
const bitsOf = (s: string) => [...s].map((c) => (c === "1" ? 1 : 0));

export function xorHtml(a: string, b: string, labels: [string, string, string] = ["", "", ""], done = false) {
  const top = bitsOf(a);
  const bottom = bitsOf(b);
  const result = top.map((bit, k) => bit ^ (bottom[k] ?? 0));
  const row = (name: string, label: string, bits: number[]) =>
    `<div class="fx-xor-row" data-row="${name}"><span class="fx-xor-label">${esc(label)}</span><span class="fx-bits">${bits.map((bit) => `<i data-bit="${bit}"></i>`).join("")}<span class="sr-only">${bits.join("")}</span></span></div>`;
  return `<div class="fx-xor"${done ? " data-done" : ""}>${row("a", labels[0], top)}${row("b", labels[1], bottom)}${row("out", labels[2], result)}</div>`;
}

export async function xorBits(ctx: Ctx, root: HTMLElement, stagger = 90) {
  const box = root.querySelector<HTMLElement>(".fx-xor")!;
  if (box.hasAttribute("data-done")) return;
  const cells = (row: string) => [...box.querySelectorAll<HTMLElement>(`[data-row="${row}"] i`)];
  const [top, bottom, out] = [cells("a"), cells("b"), cells("out")];
  const copies: HTMLElement[] = [];
  const runs: Promise<void>[] = [];
  out.forEach((cell, k) => {
    const to = center(cell, box);
    for (const source of [top[k], bottom[k]]) {
      if (!source) continue;
      const from = center(source, box);
      const copy = make("i", "fx-xor-copy", "", box);
      copy.dataset.bit = source.dataset.bit ?? "0";
      copy.style.width = `${from.w}px`;
      copy.style.height = `${from.h}px`;
      copies.push(copy);
      runs.push(ctx.animate(copy, [{ transform: place(from), opacity: 1 }, { transform: place(to), opacity: 1, offset: 0.8 }, { transform: place(to), opacity: 0 }], held(700, ease.inOut, k * stagger)));
    }
    runs.push(ctx.animate(cell, [{ transform: "scale(0.6)", opacity: 0 }, { transform: "none", opacity: 1 }], held(300, ease.out, k * stagger + 560)));
  });
  try {
    await together(...runs);
  } catch (e) {
    release(...out);
    throw e;
  } finally {
    copies.forEach((copy) => copy.remove());
  }
  box.toggleAttribute("data-done", true);
  release(...out);
}

// 9. A die tumbles and lands on a fresh nonce, a number used once. The lesson passes the value, so it can come from
// crypto.getRandomValues.
export const nonceHtml = (value = "") => `<span class="fx-nonce"><span class="fx-nonce-die">${svg("dice")}</span><code class="fx-nonce-value">${value ? esc(value) : "…"}</code></span>`;

export async function rollNonce(ctx: Ctx, root: HTMLElement, value: string, ms = 1100) {
  const die = root.querySelector<HTMLElement>(".fx-nonce-die")!;
  const out = root.querySelector<HTMLElement>(".fx-nonce-value")!;
  const up = "cubic-bezier(0.33, 1, 0.68, 1)";
  const down = "cubic-bezier(0.32, 0, 0.67, 0)";
  const before = out.textContent;
  const blur = () => [...value].map((c) => (/[0-9]/.test(c) ? String((Math.random() * 10) | 0) : /[a-f]/i.test(c) ? noise() : c)).join("");
  try {
    // Two hops with gravity: each rise slows at the top and each fall speeds up into the table.
    await together(
      ctx.animate(
        die,
        [
          { transform: "translateY(0) rotate(0deg)", easing: up },
          { transform: "translateY(-12px) rotate(240deg)", offset: 0.35, easing: down },
          { transform: "translateY(0) rotate(480deg)", offset: 0.65, easing: up },
          { transform: "translateY(-5px) rotate(620deg)", offset: 0.82, easing: down },
          { transform: "translateY(0) rotate(720deg)" },
        ],
        timing(ms, "linear"),
      ),
      frames(ctx, ms, (t) => (out.textContent = t < 1 ? blur() : value), 60),
    );
  } catch (e) {
    out.textContent = before;
    throw e;
  }
}

// 10. A keyring: keys hang around a ring, and turnKeyring turns it until key `to` hangs at the front (the bottom).
// Each turn goes the same way, so rotating keys looks like the rotation it is.
export function keyringHtml(keys: string[], active = 0) {
  const step = 360 / keys.length;
  const turn = -active * step;
  return `<div class="fx-keyring" data-active="${active}" data-turn="${turn}"><span class="fx-keyring-loop" aria-hidden="true"></span><div class="fx-keyring-spin" style="transform:rotate(${turn}deg)">${keys
    .map((key, i) => `<span class="fx-keyring-key"${i === active ? " data-active" : ""} style="--a:${i * step}deg"><span class="fx-keyring-face" style="transform:rotate(${-turn}deg)">${svg("key")}${esc(key)}</span></span>`)
    .join("")}</div></div>`;
}

export async function turnKeyring(ctx: Ctx, root: HTMLElement, to: number, ms = 1200) {
  const ring = root.querySelector<HTMLElement>(".fx-keyring")!;
  const keys = [...ring.querySelectorAll<HTMLElement>(".fx-keyring-key")];
  const from = Number(ring.dataset.active);
  if (to === from || !keys[to]) return;
  const spin = ring.querySelector<HTMLElement>(".fx-keyring-spin")!;
  const faces = keys.map((key) => key.querySelector<HTMLElement>(".fx-keyring-face")!);
  const now = Number(ring.dataset.turn);
  let next = -to * (360 / keys.length);
  while (next >= now) next -= 360;
  await together(
    ctx.animate(spin, [{ transform: `rotate(${now}deg)` }, { transform: `rotate(${next}deg)` }], timing(ms, ease.inOut)),
    // Every key turns back by the same angle, so its label stays upright all the way round.
    ...faces.map((face) => ctx.animate(face, [{ transform: `rotate(${-now}deg)` }, { transform: `rotate(${-next}deg)` }], timing(ms, ease.inOut))),
  );
  spin.style.transform = `rotate(${next}deg)`;
  faces.forEach((face) => (face.style.transform = `rotate(${-next}deg)`));
  ring.dataset.turn = String(next);
  ring.dataset.active = String(to);
  keys[from]?.removeAttribute("data-active");
  keys[to].toggleAttribute("data-active", true);
  release(spin, ...faces);
}
