// fx store: memory and storage, from an archive of cells to a spinning platter. Styles in store.css.
import { svg } from "../icons";
import { esc } from "../util";
import { type Ctx, center, ease, into, make, place, round2, svgEl, timing, together } from "./core";

const shuffle = <T>(list: T[]) => [...list].sort(() => Math.random() - 0.5);
// A point on a circle in SVG units. It prints as "x,y", which path data accepts.
const polar = (c: number, r: number, deg: number) => [round2(c + r * Math.cos((deg * Math.PI) / 180)), round2(c + r * Math.sin((deg * Math.PI) / 180))];

// 1. An archive: a grid of slots that fill in. `mine` marks one cell, so a single record stays findable in the crowd.
export function cellGridHtml(count: number, cols = 9, filled: number | number[] = 0, mine = -1) {
  const on = new Set(typeof filled === "number" ? Array.from({ length: filled }, (_, k) => k) : filled);
  return `<div class="fx-cells" style="--cols:${cols}" aria-hidden="true">${Array.from({ length: count }, (_, k) => `<i class="fx-cell"${on.has(k) ? " data-on" : ""}${k === mine ? " data-mine" : ""}><b></b></i>`).join("")}</div>`;
}

// Fills the given cells in that order, or every empty cell in a random order, one pop every `gap` ms.
export async function fillCells(ctx: Ctx, root: HTMLElement, picks?: number[], gap = 45) {
  const cells = [...root.querySelectorAll<HTMLElement>(".fx-cell")];
  const list = picks ? picks.map((k) => cells[k]).filter(Boolean) : shuffle(cells.filter((c) => !c.hasAttribute("data-on")));
  await together(
    ...list.map((c, k) => {
      c.toggleAttribute("data-on", true);
      return ctx.animate(c.firstElementChild!, [{ opacity: 0, transform: "translateY(-8px) scale(0.6)" }, { opacity: 1, transform: "none" }], into(420, k * gap));
    }),
  );
}

// 2. A stack, drawn bottom up in a box sized for `slots` items, so a push never shifts the items below it.
export const stackHtml = (items: string[], slots = 5) => `<div class="fx-stack" style="--slots:${slots}">${items.map((t) => `<span class="fx-stack-item">${esc(t)}</span>`).join("")}</div>`;

// The pushed item stays on top.
export async function pushStack(ctx: Ctx, root: HTMLElement, label: string) {
  const item = make("span", "fx-stack-item", esc(label), root.querySelector(".fx-stack")!);
  await ctx.animate(item, [{ opacity: 0, transform: "translateY(-16px)" }, { opacity: 1, transform: "none" }], into(450));
}

// Lifts the top item off and removes it. Returns its label, or null when the stack is empty.
export async function popStack(ctx: Ctx, root: HTMLElement) {
  const top = root.querySelector<HTMLElement>(".fx-stack-item:last-child");
  if (!top) return null;
  try {
    await ctx.animate(top, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-16px)" }], timing(400, ease.inOut));
  } finally {
    top.remove();
  }
  return top.textContent;
}

// 3. A ring buffer: fixed slots in a circle and a head that only moves forward. Once it laps, each write replaces the oldest value.
export function ringBufferHtml(size: number, values: string[] = [], head = 0) {
  const step = 360 / size;
  const slots = Array.from({ length: size }, (_, k) => {
    const d = `M${polar(80, 56, -90 + k * step + 3)}A56 56 0 0 1 ${polar(80, 56, -90 + (k + 1) * step - 3)}`;
    const [x, y] = polar(80, 56, -90 + (k + 0.5) * step);
    const v = values[k];
    return `<g class="fx-rb-slot"${v ? " data-on" : ""}><path class="fx-rb-base" d="${d}"/><path class="fx-rb-fill" d="${d}"/><text x="${x}" y="${y}">${esc(v ?? "")}</text></g>`;
  });
  return `<svg class="fx-rb" viewBox="0 0 160 160" data-size="${size}" data-head="${head}" aria-hidden="true">${slots.join("")}<g class="fx-rb-head" style="transform:rotate(${(head + 0.5) * step}deg)"><path d="M80 11l-5-8h10z"/></g></svg>`;
}

// Writes at the head, then moves the head on by one slot.
export async function writeRing(ctx: Ctx, root: HTMLElement, value: string) {
  const ring = root.querySelector<SVGSVGElement>(".fx-rb")!;
  const size = Number(ring.dataset.size);
  const at = Number(ring.dataset.head);
  const step = 360 / size;
  const slot = ring.querySelectorAll<SVGGElement>(".fx-rb-slot")[at % size];
  const text = slot.querySelector("text")!;
  const lapped = slot.hasAttribute("data-on");
  // An overwrite fades the old value out first, so losing the oldest entry is visible.
  if (lapped) {
    text.style.opacity = "0";
    await ctx.animate(text, [{ opacity: 1 }, { opacity: 0 }], into(300));
    text.style.opacity = "";
  }
  text.textContent = value;
  slot.toggleAttribute("data-on", true);
  await together(ctx.animate(slot.querySelector(".fx-rb-fill")!, [{ opacity: lapped ? 0.4 : 0 }, { opacity: 1 }], into(400)), ctx.animate(text, [{ opacity: 0 }, { opacity: 1 }], into(400)));
  // The head index keeps counting past size, so the rotation always runs clockwise.
  const head = ring.querySelector<SVGGElement>(".fx-rb-head")!;
  ring.dataset.head = String(at + 1);
  head.style.transform = `rotate(${(at + 1.5) * step}deg)`;
  await ctx.animate(head, [{ transform: `rotate(${(at + 0.5) * step}deg)` }, { transform: `rotate(${(at + 1.5) * step}deg)` }], into(500, 0, ease.inOut));
}

// 4. Cache slots. A hit marks its slot green. A miss marks it red, then the key flies in from `source` and takes a slot.
export const cacheHtml = (keys: (string | null)[]) =>
  `<div class="fx-cache">${keys.map((k) => `<span class="fx-cache-slot"${k ? ` data-key="${esc(k)}"` : ""}><span class="fx-cache-key">${esc(k ?? "")}</span><i class="fx-cache-mark"></i></span>`).join("")}</div>`;

// Returns true on a hit. A miss takes the first empty slot, or once the cache is full, replaces the slots in turn.
export async function readCache(ctx: Ctx, root: HTMLElement, key: string, source?: Element) {
  const box = root.querySelector<HTMLElement>(".fx-cache")!;
  const slots = [...box.querySelectorAll<HTMLElement>(".fx-cache-slot")];
  slots.forEach((s) => s.removeAttribute("data-state"));
  const found = slots.find((s) => s.dataset.key === key);
  const free = slots.findIndex((s) => !s.dataset.key);
  const turn = Number(box.dataset.turn ?? 0);
  const slot = found ?? slots[free >= 0 ? free : turn % slots.length];
  if (!found && free < 0) box.dataset.turn = String(turn + 1);
  const mark = slot.querySelector<HTMLElement>(".fx-cache-mark")!;
  mark.innerHTML = svg(found ? "check" : "x");
  slot.dataset.state = found ? "hit" : "miss";
  await ctx.animate(mark, [{ opacity: 0, transform: "scale(0.5)" }, { opacity: 1, transform: "scale(1.15)", offset: 0.6 }, { opacity: 1, transform: "none" }], into(450));
  if (found) return true;
  const name = slot.querySelector<HTMLElement>(".fx-cache-key")!;
  if (slot.dataset.key) {
    name.style.opacity = "0";
    await ctx.animate(name, [{ opacity: 1 }, { opacity: 0 }], into(300));
  }
  if (source) {
    const chip = make("span", "fx-cache-chip", esc(key), box);
    const from = center(source, box);
    try {
      await ctx.animate(chip, [{ transform: place(from, 0.9), opacity: 0 }, { transform: place(from), opacity: 1, offset: 0.15 }, { transform: place(center(slot, box)), opacity: 1 }], timing(900, ease.glide));
    } finally {
      chip.remove();
    }
  }
  slot.dataset.key = key;
  name.textContent = key;
  name.style.opacity = "";
  await ctx.animate(name, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], into(350));
  return false;
}

// 5. A page table: virtual pages on the left, physical frames on the right, joined by lines measured from the cells themselves.
export function pageTableHtml(pages: string[], physical: string[]) {
  const col = (items: string[], attr: string) => `<div class="fx-ptable-col">${items.map((t, k) => `<span class="fx-ptable-cell" ${attr}="${k}">${esc(t)}</span>`).join("")}</div>`;
  return `<div class="fx-ptable"><svg class="fx-ptable-wires" aria-hidden="true"></svg>${col(pages, "data-page")}${col(physical, "data-frame")}</div>`;
}

// Draws the line from a page to a frame and lights both ends. Mapping a page again replaces its line.
// Lines stay drawn and are measured once, so redraw them after a resize.
export async function mapPage(ctx: Ctx, root: HTMLElement, page: number, frame: number, ms = 700) {
  const table = root.querySelector<HTMLElement>(".fx-ptable")!;
  const wires = table.querySelector<SVGSVGElement>(".fx-ptable-wires")!;
  const from = table.querySelector<HTMLElement>(`.fx-ptable-cell[data-page="${page}"]`)!;
  const to = table.querySelector<HTMLElement>(`.fx-ptable-cell[data-frame="${frame}"]`)!;
  const a = center(from, table);
  const b = center(to, table);
  const x1 = round2(a.x + a.w / 2);
  const x2 = round2(b.x - b.w / 2);
  const mid = round2((x1 + x2) / 2);
  wires.querySelector(`[data-link="${page}"]`)?.remove();
  const line = svgEl("path", { d: `M${x1} ${round2(a.y)}C${mid} ${round2(a.y)} ${mid} ${round2(b.y)} ${x2} ${round2(b.y)}`, pathLength: 1, "data-link": page, "data-to": frame });
  wires.append(line);
  from.toggleAttribute("data-on", true);
  await ctx.animate(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], into(ms, 0, ease.inOut));
  table.querySelectorAll<HTMLElement>(".fx-ptable-cell[data-frame]").forEach((f) => f.toggleAttribute("data-on", !!wires.querySelector(`[data-to="${f.dataset.frame}"]`)));
  await ctx.animate(to, [{ transform: "scale(0.92)" }, { transform: "none" }], into(300));
}

// 6. An LRU shelf with the oldest item on the left. A hit lifts its item to the newest end, and a miss on a full shelf slides the oldest off.
const lruItem = (key: string) => `<span class="fx-lru-item" data-key="${esc(key)}">${esc(key)}</span>`;
export const lruHtml = (keys: string[], capacity: number) => `<div class="fx-lru" data-cap="${capacity}" style="--cap:${capacity}">${keys.map(lruItem).join("")}</div>`;

// Returns the key that fell off, or null. Items slide by FLIP: measured before and after the reorder, then played from where they were.
export async function touchLru(ctx: Ctx, root: HTMLElement, key: string) {
  const shelf = root.querySelector<HTMLElement>(".fx-lru")!;
  const items = () => [...shelf.querySelectorAll<HTMLElement>(".fx-lru-item")];
  const hit = items().find((el) => el.dataset.key === key);
  const before = new Map(items().map((el) => [el, center(el, shelf)] as const));
  let dropped: string | null = null;
  if (!hit && items().length >= Number(shelf.dataset.cap)) {
    const oldest = items()[0];
    dropped = oldest.dataset.key ?? null;
    try {
      await ctx.animate(oldest, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translate(-24px, 0)" }], timing(450, ease.inOut));
    } finally {
      oldest.remove();
    }
  }
  if (hit) shelf.append(hit);
  else shelf.insertAdjacentHTML("beforeend", lruItem(key));
  const fresh = hit ? null : shelf.lastElementChild;
  await together(
    ...items().map((el) => {
      if (el === fresh) return ctx.animate(el, [{ opacity: 0, transform: "translate(16px, 0)" }, { opacity: 1, transform: "none" }], into(500));
      const dx = before.get(el)!.x - center(el, shelf).x;
      if (!dx && el !== hit) return Promise.resolve();
      // The touched item lifts as it travels, so it reads as picked up rather than shuffled.
      const lift = el === hit ? [{ transform: `translate(${dx / 2}px, -10px)`, offset: 0.5 }] : [];
      return ctx.animate(el, [{ transform: `translate(${dx}px, 0)` }, ...lift, { transform: "none" }], into(600, 0, ease.inOut));
    }),
  );
  return dropped;
}

// 7. A heap of `size` units. A block lands in the first gap that fits, and freeing one leaves its hole behind.
type Block = { at: number; len: number; label: string };
const heapBlock = (b: Block) => `<span class="fx-heap-block" data-at="${b.at}" data-len="${b.len}" data-label="${esc(b.label)}" style="grid-column:${b.at + 1} / span ${b.len}">${esc(b.label)}</span>`;
export const heapHtml = (size: number, blocks: Block[] = []) => `<div class="fx-heap" data-size="${size}" style="--units:${size}">${blocks.map(heapBlock).join("")}</div>`;

// Returns where the block landed, or null when no gap is big enough, in which case the heap shakes once.
export async function allocHeap(ctx: Ctx, root: HTMLElement, len: number, label: string) {
  const heap = root.querySelector<HTMLElement>(".fx-heap")!;
  const size = Number(heap.dataset.size);
  const used = new Array<boolean>(size).fill(false);
  heap.querySelectorAll<HTMLElement>(".fx-heap-block").forEach((b) => {
    for (let k = 0; k < Number(b.dataset.len); k++) used[Number(b.dataset.at) + k] = true;
  });
  let at = -1;
  for (let k = 0, run = 0; k < size; k++) {
    run = used[k] ? 0 : run + 1;
    if (run === len) {
      at = k - len + 1;
      break;
    }
  }
  if (at < 0) {
    await ctx.animate(heap, [0, -5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), into(400, 0, ease.inOut));
    return null;
  }
  heap.insertAdjacentHTML("beforeend", heapBlock({ at, len, label }));
  await ctx.animate(heap.lastElementChild!, [{ opacity: 0, transform: "scaleX(0)" }, { opacity: 1, transform: "none" }], into(500));
  return at;
}

export async function freeHeap(ctx: Ctx, root: HTMLElement, label: string) {
  const block = [...root.querySelectorAll<HTMLElement>(".fx-heap-block")].find((b) => b.dataset.label === label);
  if (!block) return;
  try {
    await ctx.animate(block, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scaleY(0.4)" }], timing(400, ease.inOut));
  } finally {
    block.remove();
  }
}

// 8. Hash buckets with chaining: a key flies to its bucket and joins the end of that bucket's chain.
export const hashHtml = (buckets: number) =>
  `<div class="fx-hash" data-buckets="${buckets}">${Array.from({ length: buckets }, (_, k) => `<div class="fx-hash-row"><span class="fx-hash-index">${k}</span><span class="fx-hash-chain" data-bucket="${k}"></span></div>`).join("")}</div>`;

// Not a real hash, only a stable one, so the same key always lands in the same bucket.
export const bucketOf = (key: string, buckets: number) => [...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % buckets;

// Flies `key` from `from` (or its bucket's index) to the end of the chain, where it stays. Returns the bucket.
export async function insertHash(ctx: Ctx, root: HTMLElement, key: string, from?: Element, bucket?: number) {
  const box = root.querySelector<HTMLElement>(".fx-hash")!;
  const k = bucket ?? bucketOf(key, Number(box.dataset.buckets));
  const node = make("span", "fx-hash-node", esc(key), box.querySelector(`[data-bucket="${k}"]`)!);
  node.style.opacity = "0";
  const start = center(from ?? box.querySelectorAll(".fx-hash-index")[k], box);
  const chip = make("span", "fx-hash-node fx-hash-chip", esc(key), box);
  try {
    await ctx.animate(chip, [{ transform: place(start, 0.9), opacity: 0 }, { transform: place(start), opacity: 1, offset: 0.15 }, { transform: place(center(node, box)), opacity: 1 }], timing(900, ease.glide));
  } finally {
    chip.remove();
    node.style.opacity = "";
  }
  return k;
}

// 9. A disk platter: rings of sectors spin under a head that slides between tracks. A seek turns the wanted sector under the head.
// Tracks share the space between the hub and the rim, so any count fits.
const band = (tracks: number) => 68 / tracks;
const trackMid = (t: number, tracks: number) => round2(24 + t * band(tracks) + (band(tracks) - 4) / 2);
export function platterHtml(tracks = 3, sectors = 8, head = 0) {
  const step = 360 / sectors;
  const parts: string[] = [];
  for (let t = 0; t < tracks; t++) {
    const r0 = round2(24 + t * band(tracks));
    const r1 = round2(r0 + band(tracks) - 4);
    for (let s = 0; s < sectors; s++) {
      const a0 = s * step + 1.5;
      const a1 = (s + 1) * step - 1.5;
      parts.push(`<path class="fx-disk-sector" data-track="${t}" data-sector="${s}" d="M${polar(100, r1, a0)}A${r1} ${r1} 0 0 1 ${polar(100, r1, a1)}L${polar(100, r0, a1)}A${r0} ${r0} 0 0 0 ${polar(100, r0, a0)}Z"/>`);
    }
  }
  return `<svg class="fx-disk" viewBox="0 0 200 200" data-tracks="${tracks}" data-sectors="${sectors}" data-head="${head}" data-angle="0" aria-hidden="true"><circle class="fx-disk-plate" cx="100" cy="100" r="94"/><g class="fx-disk-spin">${parts.join("")}<circle class="fx-disk-hub" cx="100" cy="100" r="14"/></g><g class="fx-disk-head" style="transform:translateX(${trackMid(head, tracks)}px)"><line x1="100" y1="100" x2="240" y2="100"/><circle cx="100" cy="100" r="4"/></g></svg>`;
}

// The platter only turns forward, and at least a quarter turn, so a seek always reads as spinning to the sector.
export async function seekSector(ctx: Ctx, root: HTMLElement, track: number, sector: number) {
  const disk = root.querySelector<SVGSVGElement>(".fx-disk")!;
  const spin = disk.querySelector<SVGGElement>(".fx-disk-spin")!;
  const head = disk.querySelector<SVGGElement>(".fx-disk-head")!;
  const tracks = Number(disk.dataset.tracks);
  const step = 360 / Number(disk.dataset.sectors);
  const was = Number(disk.dataset.angle);
  let to = was + ((((-(sector + 0.5) * step - was) % 360) + 360) % 360);
  if (to - was < 90) to += 360;
  const x = (t: number) => `translateX(${trackMid(t, tracks)}px)`;
  const from = Number(disk.dataset.head);
  disk.dataset.angle = String(to);
  disk.dataset.head = String(track);
  disk.querySelectorAll(".fx-disk-sector[data-on]").forEach((s) => s.removeAttribute("data-on"));
  spin.style.transform = `rotate(${to}deg)`;
  head.style.transform = x(track);
  await together(
    ctx.animate(spin, [{ transform: `rotate(${was}deg)` }, { transform: `rotate(${to}deg)` }], into(1400, 0, ease.inOut)),
    ctx.animate(head, [{ transform: x(from) }, { transform: x(track) }], into(700, 0, ease.inOut)),
  );
  const hit = disk.querySelector(`.fx-disk-sector[data-track="${track}"][data-sector="${sector}"]`)!;
  hit.toggleAttribute("data-on", true);
  await ctx.animate(hit, [{ opacity: 0.3 }, { opacity: 1 }], into(300));
}

// 10. A tape between two reels. Reaching a cell means winding past every cell before it, which is why tape is slow to seek.
const reel = `<svg class="fx-tape-reel" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20"/><g><path d="M22 14V4M28.9 26l8.7 5M15.1 26l-8.7 5"/></g><circle cx="22" cy="22" r="4"/></svg>`;
export const tapeHtml = (cells: string[], at = 0) =>
  `<div class="fx-tape" data-at="${at}">${reel}<div class="fx-tape-window"><div class="fx-tape-track" style="--at:${at}">${cells.map((c) => `<span>${esc(c)}</span>`).join("")}</div><i class="fx-tape-head"></i></div>${reel}</div>`;

// Winds until cell `to` sits under the head, a fixed time per cell passed, then lights that cell.
export async function windTape(ctx: Ctx, root: HTMLElement, to: number, perCell = 240) {
  const tape = root.querySelector<HTMLElement>(".fx-tape")!;
  const track = tape.querySelector<HTMLElement>(".fx-tape-track")!;
  const cells = [...track.children] as HTMLElement[];
  const from = Number(tape.dataset.at);
  if (!cells[to]) return;
  cells.forEach((c) => c.removeAttribute("data-on"));
  if (to !== from) {
    const pitch = cells.length > 1 ? center(cells[1], track).x - center(cells[0], track).x : 0;
    const ms = Math.max(600, Math.abs(to - from) * perCell);
    // Both reels turn 60 degrees per cell, and back the other way on a rewind.
    const spun = Number(tape.dataset.spun ?? 0);
    const spin = spun - (to - from) * 60;
    const hubs = [...tape.querySelectorAll<SVGGElement>(".fx-tape-reel g")];
    tape.dataset.at = String(to);
    tape.dataset.spun = String(spin);
    track.style.setProperty("--at", String(to));
    for (const g of hubs) g.style.transform = `rotate(${spin}deg)`;
    await together(
      ctx.animate(track, [{ transform: `translateX(${-from * pitch}px)` }, { transform: `translateX(${-to * pitch}px)` }], into(ms, 0, ease.inOut)),
      ...hubs.map((g) => ctx.animate(g, [{ transform: `rotate(${spun}deg)` }, { transform: `rotate(${spin}deg)` }], into(ms, 0, ease.inOut))),
    );
  }
  cells[to].toggleAttribute("data-on", true);
  await ctx.animate(cells[to], [{ transform: "scale(0.85)" }, { transform: "none" }], into(300));
}
