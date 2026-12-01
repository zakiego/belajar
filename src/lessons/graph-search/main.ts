import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { flash, label, reducedMotion } from "../../kit/util";
import { NODES, depths, searchGrid, traverse, type Algo, type Node, type Visit } from "./graph";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, reducedMotion() ? 0 : ms));
const NAME: Record<Algo, string> = { bfs: "BFS", dfs: "DFS" };

/* ---------- 01 Same graph, queue or stack ---------- */
{
  const root = byId("flow-graph");
  const graph = byId("walk-graph");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const W = T.walk;
  const state = { algo: "bfs" as Algo, visits: [] as Visit[], leftover: [] as Node[] };
  const node = (n: Node) => graph.querySelector<SVGGElement>(`[data-node="${n}"]`)!;
  const edge = (a: Node, b: Node) => graph.querySelector<SVGGElement>(`[data-edge="${[a, b].sort().join("")}"]`);
  const light = (tags: string | string[] | null) => {
    lightCode(state.algo, tags);
    lightCode(state.algo === "bfs" ? "dfs" : "bfs", null);
  };

  // Draws the search as it stands after visit k: visited nodes with their order, tree edges,
  // what waits in the frontier, and the node just taken. k = -1 clears it.
  function paint(k: number) {
    const done = state.visits.slice(0, k + 1);
    const frontier = k >= 0 ? state.visits[k].frontier : [];
    graph.querySelectorAll<SVGGElement>(".gs-edge").forEach((e) => e.removeAttribute("data-on"));
    for (const n of NODES) {
      const at = done.findIndex((v) => v.node === n);
      const g = node(n);
      g.toggleAttribute("data-visited", at >= 0);
      g.toggleAttribute("data-current", k >= 0 && state.visits[k].node === n);
      g.toggleAttribute("data-frontier", at < 0 && frontier.includes(n));
      g.querySelector(".gs-order")!.textContent = at >= 0 ? String(at + 1) : "";
    }
    for (const v of done) if (v.parent) edge(v.parent, v.node)?.setAttribute("data-on", "");
  }

  // The queue reads front to back; the stack is listed bottom to top, so its top is on the right.
  function frontierHtml(list: Node[], added: Node[]) {
    const bfs = state.algo === "bfs";
    const chips = list.length
      ? list.map((n, i) => `<span class="gs-chip${i >= list.length - added.length ? " new" : ""}">${n}</span>`).join("")
      : `<span class="gs-muted">${W.empty}</span>`;
    const ends = list.length ? `<span class="gs-end">${bfs ? W.front : ""}</span>${chips}<span class="gs-end">${bfs ? "" : W.top}</span>` : chips;
    return `${label(bfs ? W.queue : W.stack, ` <span class="gs-muted">${bfs ? W.fifo : W.lifo}</span>`)}<div class="gs-frontier">${ends}</div>`;
  }

  const added = (k: number) => {
    const v = state.visits[k];
    const before = k ? state.visits[k - 1].frontier.length : 1;
    return v.frontier.slice(Math.max(0, before - 1 - v.skipped.length));
  };

  const visitStep = (k: number): Step => ({
    pending: W.visiting,
    caption: () => {
      const v = state.visits[k];
      const list = added(k).join(", ");
      return state.algo === "bfs" ? W.bfsVisit(v.node, list) : W.dfsVisit(v.node, list);
    },
    button: k === NODES.length - 1 ? W.summary : W.next,
    async enter(ctx) {
      const v = state.visits[k];
      paint(k - 1);
      graph.querySelectorAll("[data-current]").forEach((el) => el.removeAttribute("data-current"));
      panel.innerHTML = frontierHtml(k ? state.visits[k - 1].frontier : ["A"], []);
      if (v.skipped.length) {
        light("skip");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}${W.skipped(v.skipped.join(", "))}</div>`);
        await ctx.wait(900);
      }
      light("take");
      node(v.node).setAttribute("data-current", "");
      node(v.node).removeAttribute("data-frontier");
      await ctx.wait(600);
      const add = added(k);
      light(add.length ? ["take", "add"] : "take");
      paint(k);
      const skipRow = panel.querySelector(".check-row")?.outerHTML ?? "";
      panel.innerHTML = frontierHtml(v.frontier, add) + skipRow;
      panel.insertAdjacentHTML("beforeend", `<div class="compare reveal"><div><span class="lab">${W.visited}</span><span class="val">${v.visited.join(" ")}</span></div></div>`);
    },
  });

  const steps: Step[] = [
    {
      caption: W.pick,
      button: W.start,
      enter() {
        light(null);
        paint(-1);
        panel.innerHTML = `<ui-field class="field"><ui-field-label>${W.algo}</ui-field-label>
          <ui-segmented-control default-value="${state.algo}">
            <ui-segmented-control-indicator></ui-segmented-control-indicator>
            <ui-segmented-control-item value="bfs">BFS</ui-segmented-control-item>
            <ui-segmented-control-item value="dfs">DFS</ui-segmented-control-item>
          </ui-segmented-control></ui-field>`;
        panel.querySelector("ui-segmented-control")!.addEventListener("valuechange", (e) => {
          state.algo = (segValue(e) ?? state.algo) as Algo;
          lightCode(state.algo === "bfs" ? "dfs" : "bfs", null);
        });
      },
    },
    ...NODES.map((_, k) => visitStep(k)),
    {
      pending: W.comparing,
      caption: () => (state.algo === "bfs" ? W.bfsDone : W.dfsDone),
      button: W.startOver,
      async enter(ctx) {
        const last = state.visits.length - 1;
        light(state.algo === "dfs" && state.leftover.length ? "skip" : null);
        paint(last);
        node(state.visits[last].node).removeAttribute("data-current");
        const d = depths(state.visits);
        const shortest = depths(traverse("bfs").visits);
        const order = state.visits.map((v) => v.node);
        panel.innerHTML = `${label(W.order)}<div class="gs-table reveal">
            <span class="lab"></span>${order.map((n) => `<span class="gs-th">${n}</span>`).join("")}
            <span class="lab">${W.depth}</span>${order.map((n) => `<span class="${d[n] > shortest[n] ? "bad" : ""}">${d[n]}</span>`).join("")}
          </div>`;
        if (state.algo === "dfs" && state.leftover.length) {
          await ctx.wait(500);
          panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}${W.skipped(state.leftover.join(", "))}</div>`);
        }
        await ctx.wait(300);
      },
    },
  ];

  runner(root, steps, {
    scene(i) {
      if (i === 1) {
        const t = traverse(state.algo);
        state.visits = t.visits;
        state.leftover = t.leftover;
      }
    },
  }).go(0);
}

/* ---------- 02 Draw walls, then search ---------- */
{
  const grid = byId("maze-grid");
  const algoEl = byId("maze-algo");
  const pathEl = byId("maze-path");
  const seenEl = byId("maze-seen");
  const status = byId("maze-status");
  const walls = new Set<number>();
  const cellEl = (i: number) => grid.querySelector<HTMLElement>(`[data-cell="${i}"]`)!;
  let algo: Algo = "bfs";
  let run = 0;

  function clearMarks() {
    run++;
    grid.querySelectorAll<HTMLElement>(".gs-cell").forEach((c) => {
      c.removeAttribute("data-seen");
      c.removeAttribute("data-path");
      c.style.removeProperty("--d");
    });
    pathEl.textContent = "";
    seenEl.textContent = "";
    status.className = "status";
    status.textContent = T.maze.write;
    lightCode("path", null);
  }

  async function search() {
    clearMarks();
    const id = run;
    const res = searchGrid(algo, walls);
    const best = algo === "bfs" ? res : searchGrid("bfs", walls);
    status.textContent = T.maze.searching;
    lightCode("path", "search");
    // Cells light in visit order, faster when there are many, so a search takes about 2.5 s at most.
    const step = Math.min(60, 2500 / res.order.length);
    res.order.forEach((c, i) => {
      const el = cellEl(c);
      el.style.setProperty("--d", `${Math.round(i * step)}ms`);
      el.setAttribute("data-seen", "");
    });
    await pause(res.order.length * step + 300);
    if (id !== run) return;
    seenEl.textContent = formatNumber(res.order.length);
    flash(seenEl);
    if (!res.path.length) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${T.maze.noPath(res.order.length)}`;
      return;
    }
    lightCode("path", ["search", "path"]);
    res.path.forEach((c, i) => {
      const el = cellEl(c);
      el.style.setProperty("--d", `${i * 40}ms`);
      el.setAttribute("data-path", "");
    });
    await pause(res.path.length * 40 + 200);
    if (id !== run) return;
    const len = res.path.length - 1;
    const extra = len - (best.path.length - 1);
    pathEl.textContent = `${len} · ${extra ? T.maze.longer(extra) : T.maze.shortest}`;
    pathEl.className = `val${extra ? " bad" : ""}`;
    flash(pathEl);
    status.className = `status ${extra ? "bad" : "ok"}`;
    status.innerHTML = `${svg(extra ? "warning" : "check")}${T.maze.found(NAME[algo], len, res.order.length)}`;
  }

  grid.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button.gs-cell");
    if (!btn) return;
    const i = Number(btn.dataset.cell);
    const on = !walls.has(i);
    if (on) walls.add(i);
    else walls.delete(i);
    btn.setAttribute("aria-pressed", String(on));
    clearMarks();
  });
  algoEl.addEventListener("valuechange", (e) => {
    algo = (segValue(e) ?? algo) as Algo;
    clearMarks();
  });
  byId("maze-clear").addEventListener("action", () => {
    walls.clear();
    grid.querySelectorAll("button.gs-cell").forEach((b) => b.setAttribute("aria-pressed", "false"));
    clearMarks();
  });
  byId("maze-go").addEventListener("action", search);
  clearMarks();
}
