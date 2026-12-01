import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import { leakRefs, panelId, reach, refsInto, type Mode, type Panel, type Ref } from "./heap";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

/* ---------- A heap drawn as boxes and arrows ---------- */
type GNode = { id: string; x: number; y: number; root?: boolean };
type NodeState = "hidden" | "idle" | "marked" | "lost" | "freed";
type EdgeState = "hidden" | "on" | "cut" | "live";

const NW = 76;
const NH = 30;

function makeGraph(el: SVGSVGElement, nodes: GNode[], edges: Ref[]) {
  const at = new Map(nodes.map((n) => [n.id, n]));
  const paired = (e: Ref) => edges.some((o) => o.from === e.to && o.to === e.from);
  const f = (n: number) => n.toFixed(1);
  let html = "";
  for (const e of edges) {
    const a = at.get(e.from)!;
    const b = at.get(e.to)!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    // two arrows between the same pair sit side by side
    const off = paired(e) ? 5 : 0;
    const px = -uy * off;
    const py = ux * off;
    // distance from a box's center to its edge along the arrow
    const t = Math.min(NW / 2 / Math.max(Math.abs(ux), 1e-6), NH / 2 / Math.max(Math.abs(uy), 1e-6));
    const x1 = a.x + ux * (t + 3) + px;
    const y1 = a.y + uy * (t + 3) + py;
    const tx = b.x - ux * (t + 3) + px;
    const ty = b.y - uy * (t + 3) + py;
    const head = `M${f(tx)} ${f(ty)}L${f(tx - ux * 7 - uy * 4)} ${f(ty - uy * 7 + ux * 4)}L${f(tx - ux * 7 + uy * 4)} ${f(ty - uy * 7 - ux * 4)}Z`;
    html += `<g class="gc-edge" data-edge="${e.id}" data-state="hidden"><path class="gc-line" d="M${f(x1)} ${f(y1)}L${f(tx - ux * 6)} ${f(ty - uy * 6)}" pathLength="1"/><path class="gc-head" d="${head}"/></g>`;
  }
  for (const n of nodes) {
    html += `<g class="gc-node${n.root ? " gc-root" : ""}" data-node="${n.id}" data-state="${n.root ? "idle" : "hidden"}"><rect x="${n.x - NW / 2}" y="${n.y - NH / 2}" width="${NW}" height="${NH}" rx="8"/><text x="${n.x}" y="${n.y}">${esc(n.id)}</text></g>`;
  }
  el.innerHTML = html;
  const nodeEl = (id: string) => el.querySelector<SVGGElement>(`[data-node="${id}"]`)!;
  const edgeEl = (id: string) => el.querySelector<SVGGElement>(`[data-edge="${id}"]`)!;
  return {
    node: (id: string, s: NodeState) => nodeEl(id).setAttribute("data-state", s),
    edge: (id: string, s: EdgeState) => edgeEl(id).setAttribute("data-state", s),
  };
}

const row = (lab: string, val: string, cls = "") => `<div><span class="lab">${esc(lab)}</span><span class="val ${cls}">${val}</span></div>`;

/* ---------- 01 Mark and sweep, step by step ---------- */
{
  const root = byId("flow-gc");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const ROOTS = ["globals", "stack"];
  const OBJECTS = ["user", "profile", "cart", "items", "a", "b"];
  const nodes: GNode[] = [
    { id: "globals", x: 42, y: 58, root: true },
    { id: "stack", x: 42, y: 178, root: true },
    { id: "user", x: 180, y: 22 },
    { id: "profile", x: 330, y: 22 },
    { id: "cart", x: 180, y: 96 },
    { id: "items", x: 330, y: 96 },
    { id: "a", x: 180, y: 178 },
    { id: "b", x: 330, y: 178 },
  ];
  const edges: Ref[] = [
    { id: "g-user", from: "globals", to: "user" },
    { id: "user-profile", from: "user", to: "profile" },
    { id: "g-cart", from: "globals", to: "cart" },
    { id: "cart-items", from: "cart", to: "items" },
    { id: "s-a", from: "stack", to: "a" },
    { id: "s-b", from: "stack", to: "b" },
    { id: "a-b", from: "a", to: "b" },
    { id: "b-a", from: "b", to: "a" },
  ];
  const g = makeGraph(byId("gc-walk-graph") as unknown as SVGSVGElement, nodes, edges);
  const light = (walk: string | null, collect: string | null = null) => {
    lightCode("walk", walk);
    lightCode("collect", collect);
  };

  // Which objects exist and which references hold after step i
  function base(i: number) {
    const shown = i === 0 ? [] : i === 1 ? ["user", "profile", "cart", "items"] : OBJECTS;
    const on = new Set(["g-user", "user-profile", "g-cart", "cart-items"]);
    if (i === 0) on.clear();
    if (i >= 2) ["s-a", "s-b", "a-b", "b-a"].forEach((e) => on.add(e));
    const cut = new Set<string>();
    const drop = (ids: string[]) =>
      ids.forEach((e) => {
        on.delete(e);
        cut.add(e);
      });
    if (i >= 3) drop(["s-a", "s-b"]);
    if (i >= 4) drop(["g-user"]);
    for (const e of edges) g.edge(e.id, on.has(e.id) ? "on" : cut.has(e.id) ? "cut" : "hidden");
    const live = edges.filter((e) => on.has(e.id));
    const { path } = reach(ROOTS, live);
    for (const id of OBJECTS) g.node(id, !shown.includes(id) ? "hidden" : i >= 3 && i <= 4 && !path.has(id) ? "lost" : "idle");
    return { live, path, shown };
  }
  const heapLabel = (n: number) => label(F.heap, ` <b>${n ? F.objects(n) : F.empty}</b>`);
  const reachRows = (shown: string[], path: Map<string, string[]>) =>
    `<div class="compare" style="margin-top:0">${shown
      .map((id) => (path.has(id) ? row(id, `${F.reachable} <span class="gc-muted">${esc(path.get(id)!.join(" → "))}</span>`, "gc-ok") : row(id, F.noPath, "gc-warn")))
      .join("")}</div>`;
  const markRows = (marked: Set<string>, shown: string[], freed: Set<string> | null) =>
    `<div class="compare" style="margin-top:0">${shown
      .map((id) =>
        freed
          ? freed.has(id)
            ? row(id, F.freed, "bad")
            : row(id, F.kept, "gc-ok")
          : marked.has(id)
            ? row(id, F.marked, "gc-ok")
            : row(id, F.unmarked, "gc-muted"),
      )
      .join("")}</div>`;

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.runLines,
      enter() {
        light(null);
        base(0);
        panel.innerHTML = heapLabel(0);
      },
    },
    {
      pending: F.allocating,
      caption: F.allReachable,
      button: F.callLink,
      async enter(ctx) {
        light("alloc");
        const { shown, path } = base(1);
        panel.innerHTML = `${heapLabel(shown.length)}${reachRows(shown, path)}`;
        await ctx.wait(700);
      },
    },
    {
      pending: F.calling,
      caption: F.inLink,
      button: F.returnLink,
      async enter(ctx) {
        light("frame");
        const { shown, path } = base(2);
        panel.innerHTML = `${heapLabel(shown.length)}${reachRows(shown, path)}`;
        await ctx.wait(700);
      },
    },
    {
      caption: F.returned,
      button: F.setNull,
      enter() {
        light("ret");
        const { live } = base(3);
        const count = (id: string) => {
          const into = refsInto(live, id);
          return row(id, `${F.refCount(into.length, into.map((r) => r.from).join(", ") || F.none)}`, "gc-warn");
        };
        panel.innerHTML = `${label(F.heap, " <b>refcount</b>")}<div class="compare" style="margin-top:0">${count("a")}${count("b")}</div>
          <div class="check-row bad reveal">${svg("warning")}${F.rcLeak}</div>`;
      },
    },
    {
      caption: F.cut,
      button: F.mark,
      enter() {
        light("cut");
        const { shown, path } = base(4);
        panel.innerHTML = `${heapLabel(shown.length)}${reachRows(shown, path)}`;
      },
    },
    {
      pending: F.marking,
      caption: F.markCaption,
      button: F.sweep,
      async enter(ctx) {
        light(null, "mark");
        const { live, path, shown } = base(5);
        const marked = new Set<string>();
        const paint = () => (panel.innerHTML = `${label(F.marked, ` <b>${marked.size} / ${shown.length}</b>`)}${markRows(marked, shown, null)}`);
        paint();
        for (const id of reach(ROOTS, live).order) {
          if (ROOTS.includes(id)) continue;
          await ctx.wait(800);
          const p = path.get(id)!;
          const via = live.find((e) => e.from === p[p.length - 2] && e.to === id);
          if (via) g.edge(via.id, "live");
          g.node(id, "marked");
          marked.add(id);
          paint();
        }
        await ctx.wait(500);
        shown.filter((id) => !marked.has(id)).forEach((id) => g.node(id, "lost"));
      },
    },
    {
      pending: F.sweeping,
      caption: F.sweepCaption,
      button: F.startOver,
      async enter(ctx) {
        light(null, "sweep");
        const { live, path, shown } = base(6);
        const marked = new Set(shown.filter((id) => path.has(id)));
        for (const e of live) if (marked.has(e.to)) g.edge(e.id, "live");
        marked.forEach((id) => g.node(id, "marked"));
        shown.filter((id) => !marked.has(id)).forEach((id) => g.node(id, "lost"));
        const freed = new Set<string>();
        const paint = () => (panel.innerHTML = `${label(F.freed, ` <b>${freed.size}</b>`)}${markRows(marked, shown, freed)}`);
        paint();
        for (const id of shown) {
          if (marked.has(id)) continue;
          await ctx.wait(600);
          g.node(id, "freed");
          for (const e of edges) if (e.from === id || e.to === id) g.edge(e.id, "hidden");
          freed.add(id);
          paint();
        }
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${F.freedAll(freed.size)}</div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Cut references, then collect ---------- */
{
  const H = T.heap;
  const ROOTS = ["window", "stack"];
  const SIZE_KB: Record<string, number> = { app: 4, store: 16, user: 2, feed: 64, image: 512, draft: 1 };
  const nodes: GNode[] = [
    { id: "window", x: 42, y: 34, root: true },
    { id: "stack", x: 42, y: 204, root: true },
    { id: "app", x: 140, y: 34 },
    { id: "store", x: 245, y: 34 },
    { id: "feed", x: 350, y: 34 },
    { id: "user", x: 245, y: 124 },
    { id: "image", x: 350, y: 150 },
    { id: "draft", x: 140, y: 204 },
  ];
  // id doubles as the //#tag of the line that makes (or cuts) the reference
  const edges: (Ref & { text: string })[] = [
    { id: "app", from: "window", to: "app", text: "window.app" },
    { id: "store", from: "app", to: "store", text: "app.store" },
    { id: "feed", from: "store", to: "feed", text: "store.feed" },
    { id: "user", from: "store", to: "user", text: "store.user" },
    { id: "cover", from: "feed", to: "image", text: "feed.cover" },
    { id: "owner", from: "image", to: "feed", text: "image.owner" },
    { id: "last", from: "user", to: "feed", text: "user.lastFeed" },
    { id: "draft", from: "stack", to: "draft", text: "draft" },
    { id: "author", from: "draft", to: "user", text: "draft.author" },
  ];
  const objects = Object.keys(SIZE_KB);
  const g = makeGraph(byId("gc-heap-graph") as unknown as SVGSVGElement, nodes, edges);
  const chipsEl = byId("gc-cuts");
  const whyEl = byId("gc-why");
  const kbEl = byId("gc-heap-kb");
  const status = byId("gc-heap-status");
  const cut = new Set<string>();
  const freed = new Set<string>();
  // the path map from the last GC, cleared as soon as a reference changes
  let result: Map<string, string[]> | null = null;
  let justFreed: string[] = [];

  chipsEl.innerHTML = edges
    .map((e) => `<ui-button data-edge="${e.id}"><button type="button" class="btn btn-secondary gc-chip" aria-pressed="false">${esc(e.text)}</button></ui-button>`)
    .join("");

  const live = () => edges.filter((e) => !cut.has(e.id) && !freed.has(e.from) && !freed.has(e.to));

  function paint() {
    const alive = objects.filter((id) => !freed.has(id));
    kbEl.textContent = `${alive.reduce((s, id) => s + SIZE_KB[id], 0)} KB`;
    for (const e of edges) {
      const gone = freed.has(e.from) || freed.has(e.to);
      g.edge(e.id, gone ? "hidden" : cut.has(e.id) ? "cut" : result?.has(e.to) ? "live" : "on");
      const wrap = chipsEl.querySelector<HTMLElement>(`[data-edge="${e.id}"]`)!;
      wrap.toggleAttribute("disabled", gone);
      wrap.querySelector("button")!.setAttribute("aria-pressed", String(cut.has(e.id)));
    }
    for (const id of objects) g.node(id, freed.has(id) ? "freed" : result ? "marked" : "idle");
    whyEl.innerHTML = objects
      .map((id) => {
        if (freed.has(id)) return row(id, H.freedKb(SIZE_KB[id]), justFreed.includes(id) ? "bad" : "gc-muted");
        if (result) return row(id, esc(result.get(id)!.join(" → ")), "gc-ok");
        return row(id, `${SIZE_KB[id]} KB <span class="gc-muted">${H.inMemory}</span>`);
      })
      .join("");
    const tags = [...cut];
    lightCode("setup", tags);
    lightCode("cuts", tags);
  }

  function setStatus() {
    if (result) {
      const kb = justFreed.reduce((s, id) => s + SIZE_KB[id], 0);
      status.className = `status ${justFreed.length ? "ok" : ""}`;
      status.innerHTML = justFreed.length ? `${svg("check")}${H.freedSome(justFreed.length, kb)}` : `${svg("check")}${H.nothing}`;
    } else {
      status.className = "status";
      status.textContent = cut.size ? H.runToSee : H.hint;
    }
  }

  chipsEl.addEventListener("action", (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-edge]")?.dataset.edge;
    if (!id) return;
    if (cut.has(id)) cut.delete(id);
    else cut.add(id);
    result = null;
    justFreed = [];
    paint();
    setStatus();
  });
  byId("gc-heap-run").addEventListener("action", () => {
    const { path } = reach(ROOTS, live());
    justFreed = objects.filter((id) => !freed.has(id) && !path.has(id));
    justFreed.forEach((id) => freed.add(id));
    result = path;
    paint();
    setStatus();
    flash(kbEl);
  });
  byId("gc-heap-reset").addEventListener("action", () => {
    cut.clear();
    freed.clear();
    result = null;
    justFreed = [];
    paint();
    setStatus();
  });
  paint();
  setStatus();
}

/* ---------- 03 A forgotten listener ---------- */
{
  const L = T.leak;
  const MAX = 16;
  const SHOW = 6;
  const NAMES: Record<string, string> = { listeners: 'listeners["scroll"]', cache: "cache[]" };
  const barEl = byId("gc-bar");
  const mbEl = byId("gc-mb");
  const holdsEl = byId("gc-holds");
  const status = byId("gc-leak-status");
  let mode: Mode = "forget";
  let panels: Panel[] = [];
  let n = 0;

  const tagsFor = (m: Mode) => (m === "remove" ? ["leak", "close", "remove"] : m === "forget" ? ["leak", "close"] : ["leak", "close", "remove", "cache"]);
  const paths = () => reach(["window"], leakRefs(panels)).path;
  const say = (kind: "" | "ok" | "bad", html: string) => {
    status.className = `status ${kind}`;
    status.innerHTML = html;
  };

  function paint(fresh = -1) {
    const path = paths();
    barEl.innerHTML = Array.from({ length: MAX }, (_, k) => {
      const p = panels[k];
      if (!p) return `<span class="gc-cell"></span>`;
      const held = path.has(panelId(p.n));
      return `<span class="gc-cell ${held ? "held" : "loose"}${p.n === fresh ? " reveal" : ""}"></span>`;
    }).join("");
    mbEl.textContent = `${panels.length} · ${panels.length * 2} MB`;
    holdsEl.innerHTML = panels.length
      ? panels
          .slice(-SHOW)
          .reverse()
          .map((p) => {
            const chain = path.get(panelId(p.n));
            const text = chain ? esc(chain.map((id) => NAMES[id] ?? id).join(" → ")) : L.unreachable;
            return `<div class="check-row ${chain ? "bad" : "ok"}${p.n === fresh ? " reveal" : ""}">${svg(chain ? "warning" : "check")}<span><b class="gc-name">${panelId(p.n)}</b> ${text}</span></div>`;
          })
          .join("")
      : `<p class="gc-empty">${L.empty}</p>`;
  }

  byId("gc-open").addEventListener("action", () => {
    if (panels.length >= MAX) {
      say("bad", `${svg("warning")}${L.full}`);
      return;
    }
    n += 1;
    panels.push({ n, mode });
    paint(n);
    const held = paths().has(panelId(n));
    say(held ? "bad" : "ok", `${svg(held ? "warning" : "check")}${held ? L.held(n) : L.clean(n)}`);
    lightCode("leak", tagsFor(mode));
  });
  byId("gc-leak-run").addEventListener("action", () => {
    if (!panels.length) return;
    const path = paths();
    const before = panels.length;
    panels = panels.filter((p) => path.has(panelId(p.n)));
    const gone = before - panels.length;
    paint();
    flash(mbEl);
    if (!gone) say("bad", `${svg("x")}${L.nothingFreed(panels.length)}`);
    else if (panels.length) say("bad", `${svg("warning")}${L.freedLeft(gone, panels.length)}`);
    else say("ok", `${svg("check")}${L.freed(gone)}`);
  });
  byId("gc-leak-reset").addEventListener("action", () => {
    panels = [];
    paint();
    say("", L.start);
  });
  byId("gc-mode").addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (v !== "remove" && v !== "forget" && v !== "cache") return;
    mode = v;
    lightCode("leak", tagsFor(mode));
  });
  paint();
  say("", L.start);
}
