// fx text: words, numbers and bytes that change in place. Styles in text.css.
import { esc } from "../util";
import { type Ctx, ease, frames, lag, noise, randomHex, timing, whole } from "./core";

// 1. Turns el's text into `to` one character at a time from the left, with a short band of hex noise at the edge.
export async function scramble(ctx: Ctx, el: HTMLElement, to: string, ms = 900) {
  const from = el.textContent ?? "";
  const len = Math.max(from.length, to.length);
  await frames(ctx, ms, (t) => {
    const edge = t * (len + 4);
    let s = "";
    for (let k = 0; k < len; k++) s += k < edge - 4 ? (to[k] ?? "") : k < edge ? noise() : (from[k] ?? "");
    el.textContent = s;
  });
  el.textContent = to;
}

// 2. Every character flickers, then settles into `to` in a random order. Reads as decryption, not typing.
export async function settle(ctx: Ctx, el: HTMLElement, to: string, ms = 1000) {
  const order = [...to].map((_, k) => k).sort(() => Math.random() - 0.5);
  const done = new Set<number>();
  await frames(ctx, ms, (t) => {
    while (done.size < Math.floor(t * to.length)) done.add(order[done.size]);
    el.textContent = [...to].map((c, k) => (done.has(k) || c === " " ? c : noise())).join("");
  });
  el.textContent = to;
}

// 3. Counts a number from `from` to `to`, easing out so the last digits slow down.
export async function countTo(ctx: Ctx, el: HTMLElement, from: number, to: number, ms = 900, format = whole) {
  await frames(ctx, ms, (t) => {
    el.textContent = format(from + (to - from) * (1 - (1 - t) ** 3));
  });
}

// 4. A mechanical counter: one column of 0-9 per digit, rolled with transform.
export const odometerHtml = (value: number, digits: number) =>
  `<span class="fx-odo" aria-label="${value}">${String(value)
    .padStart(digits, "0")
    .split("")
    .map((d) => `<span class="fx-odo-col" aria-hidden="true"><span class="fx-odo-strip" style="transform:translateY(${-Number(d) * 10}%)">${"0123456789".split("").map((n) => `<span>${n}</span>`).join("")}</span></span>`)
    .join("")}</span>`;

export async function rollOdometer(ctx: Ctx, root: HTMLElement, value: number, ms = 900) {
  const odo = root.querySelector<HTMLElement>(".fx-odo")!;
  const strips = [...odo.querySelectorAll<HTMLElement>(".fx-odo-strip")];
  const digits = String(value).padStart(strips.length, "0").slice(-strips.length);
  odo.setAttribute("aria-label", String(value));
  await Promise.all(
    strips.map(async (s, k) => {
      const end = `translateY(${-Number(digits[k]) * 10}%)`;
      // Columns to the right finish last, like a real counter.
      await ctx.animate(s, [{ transform: getComputedStyle(s).transform }, { transform: end }], timing(ms, ease.inOut, lag(k * 60)));
      s.style.transform = end;
    }),
  );
}

// 5. A hex dump: offset, bytes in rows, then the printable characters. Rows rise in one after another.
export function hexDumpHtml(bytes: Uint8Array, cols = 8) {
  const rows: string[] = [];
  for (let at = 0; at < bytes.length; at += cols) {
    const chunk = [...bytes.slice(at, at + cols)];
    const hex = chunk.map((b) => b.toString(16).padStart(2, "0")).join(" ");
    const text = chunk.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join("");
    rows.push(`<div class="fx-hexrow" style="--d:${(at / cols) * 70}ms"><span class="fx-hexoff">${at.toString(16).padStart(4, "0")}</span><span>${hex}</span><span class="fx-hextext">${esc(text)}</span></div>`);
  }
  return `<div class="fx-hexdump">${rows.join("")}</div>`;
}

// 6. Two strings side by side, with every character that differs marked. Good for avalanche effects in hashes.
export function charDiffHtml(a: string, b: string) {
  const mark = (s: string, other: string) => [...s].map((c, k) => (c === other[k] ? esc(c) : `<mark class="fx-diff">${esc(c)}</mark>`)).join("");
  return `<div class="fx-diffpair"><code>${mark(a, b)}</code><code>${mark(b, a)}</code></div>`;
}

// 7. Text under a black bar. unredact slides the bar off to the right.
export const redactHtml = (text: string) => `<span class="fx-redact"><span class="fx-redact-text">${esc(text)}</span><span class="fx-redact-bar" aria-hidden="true"></span></span>`;

export async function unredact(ctx: Ctx, root: HTMLElement, ms = 700) {
  const bar = root.querySelector<HTMLElement>(".fx-redact-bar")!;
  await ctx.animate(bar, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], timing(ms, ease.inOut));
}

// 8. A line strikes through the old text, then the new text rises in beside it.
export async function strikeReplace(ctx: Ctx, el: HTMLElement, to: string, ms = 500) {
  const old = el.innerHTML;
  const marked = el.classList.contains("fx-strike");
  el.classList.add("fx-strike");
  el.innerHTML = `<span class="fx-strike-old">${old}<span class="fx-strike-line" aria-hidden="true"></span></span> <span class="fx-strike-new">${esc(to)}</span>`;
  try {
    await ctx.animate(el.querySelector(".fx-strike-line")!, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], timing(ms, ease.inOut));
    await ctx.animate(el.querySelector(".fx-strike-new")!, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], timing(400));
  } catch (e) {
    // A cancelled strike puts the old text back, so the hidden new text doesn't hold a gap open after Back.
    el.innerHTML = old;
    el.classList.toggle("fx-strike", marked);
    throw e;
  }
}

// 9. Each character over the bytes it takes in UTF-8, so "é" visibly costs two and an emoji four.
export function byteRulerHtml(text: string) {
  const enc = new TextEncoder();
  return `<div class="fx-ruler">${[...text]
    .map((c, k) => {
      const bytes = [...enc.encode(c)].map((b) => `<i>${b.toString(16).padStart(2, "0")}</i>`).join("");
      return `<span class="fx-ruler-cell" style="--d:${k * 60}ms"><b>${c === " " ? "␠" : esc(c)}</b><span>${bytes}</span></span>`;
    })
    .join("")}</div>`;
}

// 10. A strip of items that slides left one item per beat, like a stock ticker or a log tail.
export const tickerHtml = (items: string[]) => `<div class="fx-ticker"><div class="fx-ticker-track">${items.map((t) => `<span>${esc(t)}</span>`).join("")}</div></div>`;

export async function runTicker(ctx: Ctx, root: HTMLElement, beats: number, beatMs = 700) {
  const track = root.querySelector<HTMLElement>(".fx-ticker-track")!;
  const first = track.firstElementChild as HTMLElement | null;
  if (!first) return;
  const step = first.offsetWidth + parseFloat(getComputedStyle(track).columnGap || "0");
  for (let k = 1; k <= beats; k++) {
    await ctx.animate(track, [{ transform: `translateX(${-(k - 1) * step}px)` }, { transform: `translateX(${-k * step}px)` }], timing(beatMs * 0.6, ease.inOut));
    await ctx.wait(beatMs * 0.4);
  }
}

// Placeholder bytes for a demo that needs something to show before real data exists.
export const fakeHex = randomHex;
