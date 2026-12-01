import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { KEYWORD, ORDERS, USERS, fates, filtered, join, type Filter, type JoinKind, type Order, type Pair } from "./joins";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;

type Col = "u.id" | "u.name" | "o.id" | "o.item";
const NULL = `<span class="sj-null">NULL</span>`;
const cell = (r: Pair, c: Col) => {
  const v = c === "u.id" ? r.user?.id : c === "u.name" ? r.user?.name : c === "o.id" ? r.order?.id : r.order?.item;
  return v === undefined ? NULL : esc(v);
};
// A result set as a grid. Rows from index `fresh` on rise in.
function resultHtml(rows: Pair[], cols: Col[], fresh = Infinity) {
  if (!rows.length) return `<p class="sj-empty">${T.flow.empty}</p>`;
  const head = cols.map((c) => `<span class="h">${c}</span>`).join("");
  const body = rows
    .map((r, k) => {
      const cls = k >= fresh ? ` reveal" style="--d:${(k - fresh) * 120}ms` : "";
      return cols.map((c) => `<span class="${cls}">${cell(r, c)}</span>`).join("");
    })
    .join("");
  return `<div class="sj-res" style="--c:${cols.length}">${head}${body}</div>`;
}
const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${text}</div>`;

/* ---------- 01 Match users to their orders ---------- */
{
  const root = byId("flow-join");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const diagram = byId("sj-diagram");
  const linesEl = diagram.querySelector<SVGSVGElement>(".sj-lines")!;
  const F = T.flow;
  const userRow = (id: number) => diagram.querySelector<HTMLElement>(`[data-user="${id}"]`)!;
  const orderRow = (id: number) => diagram.querySelector<HTMLElement>(`[data-order="${id}"]`)!;
  const light = (tag: string | string[] | null) => lightCode("loop", tag);
  let lines: [number, number][] = [];

  // A curve from the right edge of a users row to the left edge of an orders row.
  function path(u: number, o: number) {
    const d = diagram.getBoundingClientRect();
    const a = userRow(u).getBoundingClientRect();
    const b = orderRow(o).getBoundingClientRect();
    const x1 = a.right - d.left + 4;
    const y1 = a.top + a.height / 2 - d.top;
    const x2 = b.left - d.left - 4;
    const y2 = b.top + b.height / 2 - d.top;
    const mx = (x1 + x2) / 2;
    return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
  }
  function drawLines(animateLast = false) {
    linesEl.innerHTML = lines
      .map(([u, o], k) => `<path class="sj-line${animateLast && k === lines.length - 1 ? " draw" : ""}" d="${path(u, o)}" pathLength="1"/>`)
      .join("");
  }
  new ResizeObserver(() => drawLines()).observe(diagram);

  const showResult = (rows: Pair[], fresh = Infinity, extra = "") => {
    panel.innerHTML = `${label(T.page.result, ` <b>INNER JOIN</b><span class="sj-count">${F.rows(rows.length)}</span>`)}${resultHtml(rows, ["u.name", "o.item"], fresh)}${extra}`;
  };

  // The finished state after the first `done` users were matched.
  function settle(done: number) {
    diagram.querySelectorAll<HTMLElement>(".sj-row").forEach((r) => {
      r.removeAttribute("data-state");
      r.removeAttribute("data-check");
    });
    lines = [];
    for (const u of USERS.slice(0, done)) {
      const mine = ORDERS.filter((o) => o.user_id === u.id);
      mine.forEach((o) => {
        orderRow(o.id).dataset.state = "hit";
        lines.push([u.id, o.id]);
      });
      userRow(u.id).dataset.state = mine.length ? "done" : "dropped";
    }
    drawLines();
    return join(USERS.slice(0, done), ORDERS, "inner");
  }

  // Walks every order for one user, the inner loop of a nested-loop join.
  async function scan(ctx: Ctx, k: number) {
    const rows = settle(k);
    const u = USERS[k];
    userRow(u.id).dataset.state = "active";
    showResult(rows);
    light("scan");
    for (const o of ORDERS) {
      const el = orderRow(o.id);
      el.setAttribute("data-check", "");
      await ctx.wait(500);
      el.removeAttribute("data-check");
      if (o.user_id !== u.id) continue;
      el.dataset.state = "hit";
      lines.push([u.id, o.id]);
      drawLines(true);
      rows.push({ user: u, order: o });
      showResult(rows, rows.length - 1);
      light(["scan", "match"]);
      await ctx.wait(700);
      light("scan");
    }
    const found = rows.some((r) => r.user === u);
    userRow(u.id).dataset.state = found ? "done" : "dropped";
    if (!found) light(["scan", "none"]);
    return rows;
  }

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.matchAna,
      enter() {
        light(null);
        showResult(settle(0));
      },
    },
    {
      pending: F.scanning,
      caption: F.anaTwo,
      button: F.matchBudi,
      async enter(ctx) {
        await scan(ctx, 0);
      },
    },
    {
      pending: F.scanning,
      caption: F.budiOne,
      button: F.matchCitra,
      async enter(ctx) {
        await scan(ctx, 1);
      },
    },
    {
      pending: F.scanning,
      caption: F.citraNone,
      button: F.leftovers,
      async enter(ctx) {
        const rows = await scan(ctx, 2);
        showResult(rows, Infinity, row(false, F.citraDropped));
      },
    },
    {
      caption: F.orphan,
      button: F.startOver,
      async enter(ctx) {
        light("orphan");
        const rows = settle(3);
        showResult(rows, Infinity, row(false, F.citraDropped));
        await ctx.wait(400);
        orderRow(104).dataset.state = "dropped";
        panel.insertAdjacentHTML("beforeend", row(false, F.orderDropped));
        await ctx.wait(700);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row sj-note reveal">${svg("search")}${F.comparisons}</div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 INNER, LEFT, RIGHT, FULL ---------- */
{
  const kindEl = byId("kind-input");
  const tables = byId("kind-tables");
  const sqlEl = byId("kind-sql");
  const countEl = byId("kind-count");
  const resultEl = byId("kind-result");
  const input = byId("kind-uid") as HTMLInputElement;
  const status = byId("kind-status");
  const K = T.kinds;
  const ITEMS = ["Cup", "Hat", "Bag"];
  let kind: JoinKind = "inner";
  let extra: Order[] = [];

  const mini = (cap: string, head: string[], rows: { fate: string; cells: (string | number)[] }[]) =>
    `<div class="sj-table"><div class="sj-cap">${cap}</div><div class="sj-row sj-head" style="--c:${head.length}">${head.map((h) => `<span>${h}</span>`).join("")}</div>${rows
      .map((r) => `<div class="sj-row" style="--c:${head.length}" data-fate="${r.fate}">${r.cells.map((c) => `<span>${esc(c)}</span>`).join("")}</div>`)
      .join("")}</div>`;

  function paint(msg?: { ok: boolean; text: string }) {
    const orders = [...ORDERS, ...extra];
    const rows = join(USERS, orders, kind);
    const f = fates(USERS, orders, rows);
    tables.innerHTML =
      mini("users", ["id", "name"], USERS.map((u) => ({ fate: f.user.get(u.id)!, cells: [u.id, u.name] }))) +
      mini("orders", ["id", "user_id", "item"], orders.map((o) => ({ fate: f.order.get(o.id)!, cells: [o.id, o.user_id, o.item] })));
    sqlEl.textContent = `users u ${KEYWORD[kind]} orders o`;
    countEl.textContent = T.flow.rows(rows.length);
    resultEl.innerHTML = resultHtml(rows, ["u.id", "u.name", "o.id", "o.item"]);
    if (msg) {
      status.className = `status ${msg.ok ? "ok" : "bad"}`;
      status.innerHTML = `${svg(msg.ok ? "check" : "x")}${msg.text}`;
    } else {
      status.className = "status";
      status.innerHTML = `${svg("layers")}${K[kind]}`;
    }
    lightCode("kinds", kind);
    lightCode("engine", kind);
  }

  function add() {
    const raw = input.value.trim();
    if (!/^\d+$/.test(raw)) return paint({ ok: false, text: K.needId });
    if (extra.length >= ITEMS.length) return paint({ ok: false, text: K.tooMany });
    const id = 105 + extra.length;
    const uid = Number(raw);
    extra.push({ id, user_id: uid, item: ITEMS[extra.length] });
    input.value = "";
    paint({ ok: true, text: K.added(id, uid) });
    flash(resultEl);
  }

  kindEl.addEventListener("valuechange", (e) => {
    kind = (segValue(e) ?? kind) as JoinKind;
    paint();
    flash(resultEl);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    add();
  });
  byId("kind-add").addEventListener("action", add);
  byId("kind-reset").addEventListener("action", () => {
    extra = [];
    input.value = "";
    paint();
  });
  paint();
}

/* ---------- 03 ON or WHERE ---------- */
{
  const filterEl = byId("filter-input");
  const sqlEl = byId("filter-sql");
  const countEl = byId("filter-count");
  const resultEl = byId("filter-result");
  const status = byId("filter-status");
  const note = byId("filter-note");
  const noteText = note.querySelector("span")!;
  const X = T.filter;
  let f: Filter = "none";
  let first = true;

  const base = "SELECT u.name, o.item\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id";
  const hl = (s: string) => `<span class="hl">${esc(s)}</span>`;
  const SQL: Record<Filter, string> = {
    none: `${esc(base)};`,
    on: `${esc(base)} ${hl("AND o.item = 'Lamp'")};`,
    where: `${esc(base)}\n${hl("WHERE o.item = 'Lamp'")};`,
    null: `${esc(base)}\n${hl("WHERE o.id IS NULL")};`,
  };

  function paint() {
    const rows = filtered(f, "Lamp");
    sqlEl.innerHTML = SQL[f];
    countEl.textContent = T.flow.rows(rows.length);
    resultEl.innerHTML = resultHtml(rows, ["u.name", "o.item"], first ? Infinity : 0);
    const bad = f === "where";
    status.className = `status ${bad ? "bad" : "ok"}`;
    status.innerHTML = `${svg(bad ? "warning" : "check")}${X[f]}`;
    noteText.textContent = X.whereNote;
    note.toggleAttribute("data-off", !bad);
    lightCode("filters", f);
    first = false;
  }

  filterEl.addEventListener("valuechange", (e) => {
    f = (segValue(e) ?? f) as Filter;
    paint();
  });
  paint();
}
