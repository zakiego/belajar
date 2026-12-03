// fx topo: nodes, links and the shapes networks take. Styles in topo.css.
// The overlay motions (1 to 4, 7 and 8) measure the lesson's own nodes and draw into root, which must be positioned.
// What they draw stays as part of the picture until clearOverlays(root), so a step's scene calls that before drawing
// again. The diagrams (5, 6, 9 and 10) are markup that lays itself out from the data it's given.
import { svg } from "../icons";
import { esc } from "../util";
import { type Ctx, type Spot, type XY, clamp01, ease, frames, held, inOut, lerp, make, percent, place, reach, release, spot, svgEl, timing, together, touch } from "./core";
import { spawnChip, type ChipOpts, type Status } from "./packet";

const f = (n: number) => +n.toFixed(1);
const seg = (p: XY, q: XY) => `M${f(p.x)} ${f(p.y)}L${f(q.x)} ${f(q.y)}`;

// The one SVG per root that overlay lines go into, in root's own pixels.
function layer(root: HTMLElement) {
  let el = root.querySelector<SVGSVGElement>(":scope > svg.fx-layer");
  if (!el) {
    el = svgEl("svg", { class: "fx-layer", "aria-hidden": "true" });
    // Appended after the flow's own trail, so a lit route paints over the plain wire.
    root.append(el);
  }
  return el;
}

function addLine(root: HTMLElement, d: string, cls: string, tone: Status = "") {
  const el = svgEl("path", { class: cls, d, pathLength: 1 });
  if (tone) el.dataset.tone = tone;
  layer(root).append(el);
  return el;
}

// An HTML piece that stays on the picture after its motion.
function keep(root: HTMLElement, cls: string, html = "") {
  const el = make("span", cls, html, root);
  el.dataset.fxOverlay = "";
  return el;
}

// Removes everything the overlay motions left in root.
export const clearOverlays = (root: HTMLElement) => root.querySelectorAll(":scope > .fx-layer, :scope > [data-fx-overlay]").forEach((el) => el.remove());

// Draws a pathLength=1 line in, then pins it drawn, so the picture no longer leans on the animation's fill.
async function drawIn(ctx: Ctx, el: SVGElement, ms: number, delay = 0, easing: string = ease.inOut) {
  await ctx.animate(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], held(ms, easing, delay));
  el.style.strokeDashoffset = "0";
}

// The segment between two spots, cut back to their edges, so a line meets a node instead of running under it.
function span(a: XY, b: XY, gap = 4): [XY, XY] {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = len ? (b.x - a.x) / len : 0;
  const uy = len ? (b.y - a.y) / len : 0;
  const cut = (p: XY) => (p.w || p.h ? reach(p.w ?? 0, p.h ?? 0, ux, uy) + gap : 0);
  const ca = cut(a);
  const cb = cut(b);
  if (!len || ca + cb >= len) {
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return [mid, mid];
  }
  return [
    { x: a.x + ux * ca, y: a.y + uy * ca },
    { x: b.x - ux * cb, y: b.y - uy * cb },
  ];
}

// 1. A clamp bites onto the wire between a and b, `at` of the way along, and a dashed line drops from it to `sink`,
// where the copies pile up. Hand the returned clamp to packet's wiretap as its tap.
export async function tapWire(ctx: Ctx, root: HTMLElement, a: Spot, b: Spot, sink: Spot, o: { at?: number } = {}) {
  const p = spot(a, root);
  const q = spot(b, root);
  const s = spot(sink, root);
  const at = { x: lerp(p.x, q.x, o.at ?? 0.5), y: lerp(p.y, q.y, o.at ?? 0.5) };
  const clamp = keep(root, "fx-clamp");
  clamp.style.transform = place(at);
  // The drop runs from the clamp's rim to the sink's edge, at whatever angle the two sit.
  const len = Math.hypot(s.x - at.x, s.y - at.y) || 1;
  const ux = (s.x - at.x) / len;
  const uy = (s.y - at.y) / len;
  const start = clamp.offsetWidth / 2 + 2;
  const end = len - (s.w || s.h ? reach(s.w ?? 0, s.h ?? 0, ux, uy) + 4 : 0);
  const drop = keep(root, "fx-drop", '<span class="fx-drop-line"></span>');
  drop.style.height = `${Math.max(0, end - start)}px`;
  drop.style.transform = `translate(${at.x + ux * start}px, ${at.y + uy * start}px) rotate(${Math.atan2(-ux, uy)}rad) translateX(-50%)`;
  const dashes = drop.firstElementChild as HTMLElement;
  try {
    await ctx.animate(clamp, [{ transform: place(at, 0), opacity: 0 }, { transform: place(at, 1.4), opacity: 1, offset: 0.6 }, { transform: place(at), opacity: 1 }], timing(500));
    // The dashes slide down inside the clipped drop, so the line grows without its dashes stretching.
    await ctx.animate(dashes, [{ transform: "translateY(-100%)" }, { transform: "none" }], timing(800, ease.inOut));
    dashes.style.transform = "none";
  } catch (e) {
    clamp.remove();
    drop.remove();
    throw e;
  }
  return clamp;
}

// 2. A line draws itself from one node to another and stops at both edges. Returns it, so a later step can recolor it
// through data-tone.
export async function drawEdge(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot, o: { tone?: Status; ms?: number } = {}) {
  const [p, q] = span(spot(from, root), spot(to, root));
  const edge = addLine(root, seg(p, q), "fx-edge", o.tone);
  try {
    await drawIn(ctx, edge, o.ms ?? 700);
  } catch (e) {
    edge.remove();
    throw e;
  }
  return edge;
}

// 3. Rings spread out from a node and fade, like a ping or a heartbeat. They start under the node and clean up after
// themselves.
export async function ripple(ctx: Ctx, root: HTMLElement, node: Spot, o: { rings?: number; tone?: Status; ms?: number; scale?: number } = {}) {
  const c = spot(node, root);
  const size = Math.max(c.w ?? 0, c.h ?? 0, 24);
  const ms = o.ms ?? 1400;
  const rings = Array.from({ length: o.rings ?? 3 }, () => {
    const ring = make("span", "fx-ripple", "", root);
    ring.style.width = ring.style.height = `${size}px`;
    if (o.tone) ring.dataset.tone = o.tone;
    return ring;
  });
  try {
    await together(
      ...rings.map((ring, k) =>
        ctx.animate(ring, [{ transform: place(c, 0.9), opacity: 0 }, { transform: place(c, 1.05), opacity: 0.8, offset: 0.12 }, { transform: place(c, o.scale ?? 2.4), opacity: 0 }], held(ms, ease.out, k * ms * 0.28)),
      ),
    );
  } finally {
    rings.forEach((ring) => ring.remove());
  }
}

// 4. One node fans out to many: a line draws to each target, a beat apart, and each target pulses as its line lands.
// mesh runs a fan from every node to the ones after it, so a full mesh visibly needs n(n-1)/2 links.
export type FanOpts = { tone?: Status; ms?: number; stagger?: number };

export async function fanOut(ctx: Ctx, root: HTMLElement, from: Spot, to: Spot[], o: FanOpts = {}) {
  const a = spot(from, root);
  const edges: SVGPathElement[] = [];
  try {
    await together(
      ...to.map(async (target, k) => {
        const [p, q] = span(a, spot(target, root));
        const edge = addLine(root, seg(p, q), "fx-edge", o.tone);
        edges.push(edge);
        await drawIn(ctx, edge, o.ms ?? 700, k * (o.stagger ?? 120));
        await ripple(ctx, root, target, { rings: 1, ms: 700, scale: 1.8, tone: o.tone });
      }),
    );
  } catch (e) {
    edges.forEach((edge) => edge.remove());
    throw e;
  }
}

export async function mesh(ctx: Ctx, root: HTMLElement, nodes: Spot[], o: FanOpts = {}) {
  for (let k = 0; k < nodes.length - 1; k++) await fanOut(ctx, root, nodes[k], nodes.slice(k + 1), o);
}

// 5. A hash ring. Positions run from 0 to 1 clockwise from the top, each node sits at its own, and `keys` adds plain
// dots. walkRing drops a key at its position, draws the arc clockwise to the first node it meets and marks that node
// as the owner. Resolves the owner's index. The key and its arc stay until the next walk replaces them.
export type RingNode = { label: string; at: number };

const RING = { size: 240, r: 84 };
const onRing = (t: number, r = RING.r) => ({ x: RING.size / 2 + r * Math.sin(2 * Math.PI * t), y: RING.size / 2 - r * Math.cos(2 * Math.PI * t) });

export function hashRingHtml(nodes: RingNode[], keys: number[] = []) {
  const c = RING.size / 2;
  const dots = keys.map((k) => {
    const p = onRing(k);
    return `<circle class="fx-hashring-dot" cx="${f(p.x)}" cy="${f(p.y)}" r="3"/>`;
  });
  const marks = nodes.map((n) => {
    const p = onRing(n.at);
    const l = onRing(n.at, RING.r + 20);
    const anchor = l.x > c + 8 ? "start" : l.x < c - 8 ? "end" : "middle";
    return `<g class="fx-hashring-node" data-at="${n.at}"><circle cx="${f(p.x)}" cy="${f(p.y)}" r="7"/><text x="${f(l.x)}" y="${f(l.y)}" text-anchor="${anchor}" dominant-baseline="central">${esc(n.label)}</text></g>`;
  });
  return `<svg class="fx-hashring" viewBox="0 0 ${RING.size} ${RING.size}" aria-hidden="true"><circle class="fx-hashring-base" cx="${c}" cy="${c}" r="${RING.r}"/>${dots.join("")}${marks.join("")}</svg>`;
}

export async function walkRing(ctx: Ctx, root: HTMLElement, at: number, ms = 1600) {
  const ring = root.querySelector<SVGSVGElement>(".fx-hashring")!;
  const nodes = [...ring.querySelectorAll<SVGGElement>(".fx-hashring-node")];
  if (!nodes.length) return -1;
  // How far clockwise each node is from the key, wrapping past 1 back to 0. The nearest one owns it.
  const gaps = nodes.map((n) => (Number(n.dataset.at) - at + 1) % 1);
  const owner = gaps.indexOf(Math.min(...gaps));
  const gap = gaps[owner];
  ring.querySelectorAll(".fx-hashring-walk").forEach((el) => el.remove());
  nodes.forEach((n) => n.removeAttribute("data-owner"));
  const k = onRing(at);
  const o = onRing(Number(nodes[owner].dataset.at));
  const arc = svgEl("path", { class: "fx-hashring-walk fx-hashring-arc", d: `M${f(k.x)} ${f(k.y)}A${RING.r} ${RING.r} 0 ${gap > 0.5 ? 1 : 0} 1 ${f(o.x)} ${f(o.y)}`, pathLength: 1 });
  const key = svgEl("circle", { class: "fx-hashring-walk fx-hashring-key", cx: f(k.x), cy: f(k.y), r: 5 });
  // Under the nodes, so the owner's dot covers the end of the arc.
  ring.insertBefore(arc, nodes[0]);
  ring.insertBefore(key, nodes[0]);
  try {
    await ctx.animate(key, [{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], timing(400));
    if (gap > 0) await drawIn(ctx, arc, 400 + gap * ms);
  } catch (e) {
    arc.remove();
    key.remove();
    throw e;
  }
  nodes[owner].toggleAttribute("data-owner", true);
  return owner;
}

// 6. A tree that grows one level at a time: the edges into a level draw down from their parents, then its nodes pop
// in. `shown` levels start visible, and growTree stops after level `upTo`. Keep labels short, since every leaf gets
// the width of the longest one.
export type TreeNode = { label: string; children?: TreeNode[] };
type Placed = { label: string; x: number; depth: number; parent?: Placed };

const TREE = { row: 64, h: 22, char: 7, pad: 14 };

// Leaves take one slot each from left to right, and a parent sits over the middle of its children.
function layoutTree(tree: TreeNode) {
  const all: Placed[] = [];
  let leaves = 0;
  const walk = (n: TreeNode, depth: number, parent?: Placed): Placed => {
    const me: Placed = { label: n.label, x: 0, depth, parent };
    all.push(me);
    const kids = (n.children ?? []).map((c) => walk(c, depth + 1, me));
    me.x = kids.length ? (kids[0].x + kids[kids.length - 1].x) / 2 : leaves++;
    return me;
  };
  walk(tree, 0);
  return { all, leaves, depth: Math.max(...all.map((p) => p.depth)) + 1 };
}

export function treeHtml(tree: TreeNode, shown = 1) {
  const { all, leaves, depth } = layoutTree(tree);
  const widthOf = (p: Placed) => p.label.length * TREE.char + TREE.pad;
  const slot = Math.max(44, ...all.map(widthOf)) + 10;
  const X = (p: Placed) => (p.x + 0.5) * slot;
  const Y = (p: Placed) => TREE.h / 2 + 1 + p.depth * TREE.row;
  const edges = Array.from({ length: depth }, () => [] as string[]);
  const nodes = Array.from({ length: depth }, () => [] as string[]);
  for (const p of all) {
    if (p.parent) edges[p.depth].push(`<path class="fx-tree-edge" pathLength="1" d="${seg({ x: X(p.parent), y: Y(p.parent) + TREE.h / 2 }, { x: X(p), y: Y(p) - TREE.h / 2 })}"/>`);
    const w = widthOf(p);
    nodes[p.depth].push(
      `<g class="fx-tree-node"><rect x="${f(X(p) - w / 2)}" y="${f(Y(p) - TREE.h / 2)}" width="${w}" height="${TREE.h}" rx="${TREE.h / 2}"/><text x="${f(X(p))}" y="${f(Y(p))}" text-anchor="middle" dominant-baseline="central">${esc(p.label)}</text></g>`,
    );
  }
  const group = (kind: string, items: string[], d: number) => `<g class="fx-tree-${kind}" data-level="${d}"${d < shown ? " data-on" : ""}>${items.join("")}</g>`;
  const width = f(leaves * slot);
  const height = (depth - 1) * TREE.row + TREE.h + 2;
  // max-width keeps a small tree at its own size instead of blowing its text up to fill the stage.
  return `<svg class="fx-tree" viewBox="0 0 ${width} ${height}" style="max-width:${width}px" aria-hidden="true">${edges.map((e, d) => group("edges", e, d)).join("")}${nodes.map((n, d) => group("nodes", n, d)).join("")}</svg>`;
}

export async function growTree(ctx: Ctx, root: HTMLElement, upTo = Infinity) {
  const tree = root.querySelector<SVGSVGElement>(".fx-tree")!;
  const edgeLevels = [...tree.querySelectorAll<SVGGElement>(".fx-tree-edges")];
  const nodeLevels = [...tree.querySelectorAll<SVGGElement>(".fx-tree-nodes")];
  for (let d = 0; d < nodeLevels.length && d <= upTo; d++) {
    if (nodeLevels[d].hasAttribute("data-on")) continue;
    const edges = [...edgeLevels[d].querySelectorAll<SVGPathElement>(".fx-tree-edge")];
    const nodes = [...nodeLevels[d].querySelectorAll<SVGGElement>(".fx-tree-node")];
    try {
      await together(...edges.map((edge, k) => ctx.animate(edge, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], held(600, ease.inOut, k * 60))));
      await together(...nodes.map((node, k) => ctx.animate(node, [{ transform: "scale(0.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], held(400, ease.out, k * 60))));
    } catch (e) {
      release(...edges, ...nodes);
      throw e;
    }
    edgeLevels[d].toggleAttribute("data-on", true);
    nodeLevels[d].toggleAttribute("data-on", true);
    release(...edges, ...nodes);
    await ctx.wait(250);
  }
}

// 7. A route lights up hop by hop: one line draws through every hop in order at a steady pace, and each hop gets a
// ring the moment the line reaches it. Between the two ends the line runs under the hops.
export async function lightRoute(ctx: Ctx, root: HTMLElement, hops: Spot[], o: { tone?: Status; ms?: number } = {}) {
  const pts = hops.map((h) => spot(h, root));
  if (pts.length < 2) return;
  const way = [span(pts[0], pts[1])[0], ...pts.slice(1, -1), span(pts[pts.length - 2], pts[pts.length - 1])[1]];
  const lengths = way.slice(1).map((p, k) => Math.hypot(p.x - way[k].x, p.y - way[k].y));
  const total = lengths.reduce((sum, l) => sum + l, 0) || 1;
  const ms = o.ms ?? 600 + total * 4;
  // When the line reaches each hop. The line draws linearly, so these stay exact.
  const reached = [0];
  for (const l of lengths) reached.push(reached[reached.length - 1] + (l / total) * ms);
  const line = addLine(root, `M${way.map((p) => `${f(p.x)} ${f(p.y)}`).join("L")}`, "fx-edge fx-route", o.tone);
  const rings = pts.map((p) => {
    const ring = keep(root, "fx-hop");
    ring.style.width = `${(p.w ?? 0) + 12}px`;
    ring.style.height = `${(p.h ?? 0) + 12}px`;
    ring.style.transform = place(p);
    if (o.tone) ring.dataset.tone = o.tone;
    return ring;
  });
  try {
    await together(
      drawIn(ctx, line, ms, 0, "linear"),
      ...rings.map((ring, k) => ctx.animate(ring, [{ transform: place(pts[k], 0.7), opacity: 0 }, { transform: place(pts[k]), opacity: 1 }], held(400, ease.out, reached[k]))),
    );
  } catch (e) {
    line.remove();
    rings.forEach((ring) => ring.remove());
    throw e;
  }
  rings.forEach((ring) => (ring.style.opacity = "1"));
}

// 8. A firewall the lesson places like any node. crossFirewall sends a chip at it: blocked, the chip turns red, knocks
// against the wall and fades there; allowed, the wall checks it with a green ring and it carries on to `to`.
export const firewallHtml = (label = "") => `<span class="fx-wall">${svg("shield")}${label ? `<span class="fx-wall-label">${esc(label)}</span>` : ""}</span>`;

export async function crossFirewall(ctx: Ctx, root: HTMLElement, from: Spot, wall: Element, to: Spot, text: string, o: ChipOpts & { allow?: boolean } = {}) {
  // The shield itself is the target, so a label under it doesn't pull the chip off center.
  const shield = wall.querySelector("svg") ?? wall;
  const a = spot(from, root);
  const w = spot(shield, root);
  const ms = o.ms ?? 2400;
  const chip = spawnChip(root, text, o);
  try {
    if (o.allow) {
      const b = spot(to, root);
      await ctx.animate(chip, [{ transform: place(a), opacity: 0 }, { transform: place(a), opacity: 1, offset: 0.2 }, { transform: place(w), opacity: 1 }], timing(ms / 2, ease.glide));
      await ripple(ctx, root, shield, { rings: 1, tone: "ok", ms: 700, scale: 1.8 });
      await ctx.animate(chip, [{ transform: place(w), opacity: 1 }, { transform: place(b), opacity: 1, offset: 0.8 }, { transform: place(b), opacity: 0 }], timing(ms / 2, ease.glide));
    } else {
      const hit = touch(a, w, chip);
      const len = Math.hypot(w.x - a.x, w.y - a.y) || 1;
      const back = (d: number) => ({ x: hit.x - ((w.x - a.x) / len) * d, y: hit.y - ((w.y - a.y) / len) * d });
      await ctx.animate(chip, [{ transform: place(a), opacity: 0 }, { transform: place(a), opacity: 1, offset: 0.2 }, { transform: place(hit), opacity: 1 }], timing(ms / 2, ease.glide));
      chip.dataset.tone = "bad";
      await together(
        ripple(ctx, root, shield, { rings: 1, tone: "bad", ms: 700, scale: 1.8 }),
        ctx.animate(chip, [{ transform: place(hit) }, { transform: place(back(6)) }, { transform: place(hit) }, { transform: place(back(3)) }, { transform: place(hit) }], timing(500, ease.inOut)),
      );
      await ctx.animate(chip, [{ transform: place(hit), opacity: 1 }, { transform: place(hit, 0.85), opacity: 0 }], timing(400));
    }
  } finally {
    chip.remove();
  }
}

// 9. A cluster with every pair of nodes linked. The first `split` labels form the left side and the rest the right,
// so partitionCluster can cut it down the middle: a red line draws, the links across it snap, and the sides drift
// apart. healCluster plays it back. A link that crosses is two halves, so each half leaves with its own side.
const CLUSTER = { w: 260, h: 200, r: 70, node: 13, drift: 12 };

export function clusterHtml(labels: string[], split: number, parted = false) {
  const cx = CLUSTER.w / 2;
  const cy = CLUSTER.h / 2;
  const left = Math.min(Math.max(split, 0), labels.length);
  // Each side spreads over its own half of the circle, so the cut is always the vertical line through the middle.
  const spread = (count: number, from: number) => Array.from({ length: count }, (_, k) => ((from + (180 * (k + 1)) / (count + 1)) * Math.PI) / 180);
  const pts = [...spread(left, 90), ...spread(labels.length - left, -90)].map((rad) => ({ x: cx + CLUSTER.r * Math.cos(rad), y: cy + CLUSTER.r * Math.sin(rad) }));
  const side = (i: number) => (i < left ? "a" : "b");
  const parts = { a: [] as string[], b: [] as string[] };
  const link = (p: XY, q: XY, cut = false) => `<path class="fx-cluster-link${cut ? " fx-link-cut" : ""}" d="${seg(p, q)}"/>`;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (side(i) === side(j)) {
        parts[side(i)].push(link(pts[i], pts[j]));
        continue;
      }
      // Left nodes come first, so i is on the left. The halves meet exactly where the link crosses the cut.
      const t = (cx - pts[i].x) / (pts[j].x - pts[i].x);
      const mid = { x: cx, y: lerp(pts[i].y, pts[j].y, t) };
      parts.a.push(link(pts[i], mid, true));
      parts.b.push(link(mid, pts[j], true));
    }
  }
  labels.forEach((label, i) =>
    parts[side(i)].push(`<g class="fx-cluster-node"><circle cx="${f(pts[i].x)}" cy="${f(pts[i].y)}" r="${CLUSTER.node}"/><text x="${f(pts[i].x)}" y="${f(pts[i].y)}" text-anchor="middle" dominant-baseline="central">${esc(label)}</text></g>`),
  );
  // The drift goes to CSS as a variable, so the parted state and the motion can't disagree on it.
  return `<svg class="fx-cluster" viewBox="0 0 ${CLUSTER.w} ${CLUSTER.h}" style="--fx-drift:${CLUSTER.drift}px"${parted ? " data-parted" : ""} aria-hidden="true"><g class="fx-part-a">${parts.a.join("")}</g><g class="fx-part-b">${parts.b.join("")}</g><path class="fx-cluster-cut" pathLength="1" d="M${cx} 8V${CLUSTER.h - 8}"/></svg>`;
}

function clusterParts(root: HTMLElement) {
  const cluster = root.querySelector<SVGSVGElement>(".fx-cluster")!;
  return {
    cluster,
    cut: cluster.querySelector<SVGPathElement>(".fx-cluster-cut")!,
    left: cluster.querySelector<SVGGElement>(".fx-part-a")!,
    right: cluster.querySelector<SVGGElement>(".fx-part-b")!,
    snapped: [...cluster.querySelectorAll<SVGPathElement>(".fx-link-cut")],
  };
}

export async function partitionCluster(ctx: Ctx, root: HTMLElement, ms = 1600) {
  const { cluster, cut, left, right, snapped } = clusterParts(root);
  if (cluster.hasAttribute("data-parted")) return;
  const apart = timing(ms * 0.65, ease.inOut);
  try {
    await ctx.animate(cut, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing(ms * 0.35, ease.inOut));
    // The links across the cut go red the moment it lands, then fade as the sides pull apart.
    cluster.toggleAttribute("data-parting", true);
    await together(
      ctx.animate(left, [{ transform: "translateX(0)" }, { transform: `translateX(${-CLUSTER.drift}px)` }], apart),
      ctx.animate(right, [{ transform: "translateX(0)" }, { transform: `translateX(${CLUSTER.drift}px)` }], apart),
      ...snapped.map((l) => ctx.animate(l, [{ opacity: 1 }, { opacity: 0.3 }], apart)),
    );
    cluster.toggleAttribute("data-parted", true);
  } finally {
    cluster.removeAttribute("data-parting");
    release(cut, left, right, ...snapped);
  }
}

export async function healCluster(ctx: Ctx, root: HTMLElement, ms = 1400) {
  const { cluster, cut, left, right, snapped } = clusterParts(root);
  if (!cluster.hasAttribute("data-parted")) return;
  const back = timing(ms * 0.65, ease.inOut);
  try {
    await together(
      ctx.animate(left, [{ transform: `translateX(${-CLUSTER.drift}px)` }, { transform: "translateX(0)" }], back),
      ctx.animate(right, [{ transform: `translateX(${CLUSTER.drift}px)` }, { transform: "translateX(0)" }], back),
      ...snapped.map((l) => ctx.animate(l, [{ opacity: 0.3 }, { opacity: 1 }], back)),
    );
    await ctx.animate(cut, [{ opacity: 1 }, { opacity: 0 }], timing(ms * 0.35));
    cluster.removeAttribute("data-parted");
  } finally {
    release(cut, left, right, ...snapped);
  }
}

// 10. A load meter for one node: a bar that fills to the load, green with room to spare, amber when busy and red
// when nearly full. setLoads drives every meter in root at once, in document order.
const levelOf = (v: number) => (v >= 0.85 ? "full" : v >= 0.6 ? "busy" : "ok");

export function loadHtml(value = 0) {
  const v = clamp01(value);
  return `<span class="fx-load" data-level="${levelOf(v)}" data-value="${v}"><span class="fx-load-bar"><i style="transform:scaleX(${v})"></i></span><span class="fx-load-num">${percent(v)}</span></span>`;
}

export async function setLoad(ctx: Ctx, meter: HTMLElement, value: number, ms = 700) {
  const el = meter.matches(".fx-load") ? meter : meter.querySelector<HTMLElement>(".fx-load")!;
  const bar = el.querySelector<HTMLElement>(".fx-load-bar i")!;
  const num = el.querySelector<HTMLElement>(".fx-load-num")!;
  const from = Number(el.dataset.value) || 0;
  const to = clamp01(value);
  const show = (v: number) => {
    num.textContent = percent(v);
    el.dataset.level = levelOf(v);
  };
  try {
    await together(
      ctx.animate(bar, [{ transform: `scaleX(${from})` }, { transform: `scaleX(${to})` }], timing(ms, ease.inOut)),
      frames(ctx, ms, (t) => show(lerp(from, to, inOut(t)))),
    );
  } catch (e) {
    show(from);
    throw e;
  }
  bar.style.transform = `scaleX(${to})`;
  el.dataset.value = String(to);
}

export const setLoads = (ctx: Ctx, root: HTMLElement, values: number[], ms?: number) =>
  together(...[...root.querySelectorAll<HTMLElement>(".fx-load")].map((m, k) => setLoad(ctx, m, values[k] ?? Number(m.dataset.value), ms)));
