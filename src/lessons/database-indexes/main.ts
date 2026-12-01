import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, reducedMotion, short } from "../../kit/util";
import { INNERS, LEAVES, ROOT, USERS, disp, litTree, lookup, normalize, treeHtml, why, type Lookup, type User } from "./data";

const byId = (id: string) => document.getElementById(id)!;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, reducedMotion() ? 0 : ms));
const field = (labelText: string, placeholder: string, value: string) =>
  `<ui-field class="field"><ui-field-label>${labelText}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(value)}" placeholder="${placeholder}" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>`;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;

/* ---------- 01 Find a user: scan vs index ---------- */
{
  const input = byId("find-input") as HTMLInputElement;
  const modeEl = byId("find-mode");
  const rowsEl = byId("find-rows");
  const idxPanel = byId("find-idx");
  const treeEl = byId("find-tree");
  const count = byId("find-count");
  const idxCount = byId("find-idx-count");
  const status = byId("find-status");
  const findWrap = byId("find-wrap");
  const scanOut = byId("find-scan-out");
  const indexOut = byId("find-index-out");
  let mode: "scan" | "index" = "scan";
  let run = 0;

  rowsEl.innerHTML = USERS.map((u) => `<span class="ix-row" data-id="${u.id}"><span class="rid">${String(u.id).padStart(2, "0")}</span>${u.email}</span>`).join("");
  treeEl.innerHTML = treeHtml();
  const rowEl = (id: number) => rowsEl.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  for (const out of [scanOut, indexOut]) {
    out.textContent = "not run yet";
    out.classList.add("muted");
  }
  const report = (out: HTMLElement, text: string) => {
    out.textContent = text;
    out.classList.remove("muted");
    flash(out);
  };

  // Stops any search in progress and clears its marks.
  function reset() {
    run++;
    rowsEl.querySelectorAll<HTMLElement>(".ix-row").forEach((r) => r.removeAttribute("data-state"));
    litTree(treeEl, []);
    count.textContent = "";
    idxCount.textContent = mode === "scan" ? "not created" : "";
    idxPanel.toggleAttribute("data-off", mode === "scan");
    status.className = "status";
    status.textContent = input.value.trim() ? "" : "Write an email, then press Find";
    lightCode("find-scan", null);
    lightCode("find-index", null);
  }

  async function find() {
    if (!input.reportValidity()) return;
    reset();
    const id = run;
    const alive = () => id === run;
    const email = normalize(input.value);
    const n = USERS.length;
    status.textContent = "Searching…";

    if (mode === "scan") {
      lightCode("find-scan", "scan");
      let hit: User | null = null;
      for (const [i, u] of USERS.entries()) {
        const el = rowEl(u.id);
        el.dataset.state = "reading";
        count.textContent = `${i + 1} of ${n} rows read`;
        await pause(170);
        if (!alive()) return;
        if (u.email === email) {
          hit = u;
          lightCode("find-scan", ["scan", "match"]);
        }
        el.dataset.state = u === hit ? "hit" : "read";
      }
      report(scanOut, `${n} rows read`);
      status.className = `status ${hit ? "ok" : "bad"}`;
      status.innerHTML = hit ? `${svg("check")}Row ${hit.id}, after all ${n} rows` : `${svg("x")}No match in all ${n} rows`;
      return;
    }

    const L = lookup(email);
    const path = ["root", `i${L.r}`, `l${L.leaf}`];
    lightCode("find-index", "walk");
    for (let k = 0; k < path.length; k++) {
      litTree(treeEl, path.slice(0, k + 1), k === path.length - 1 ? (L.hit?.id ?? null) : null);
      idxCount.textContent = `${k + 1} of 3 pages read`;
      await pause(650);
      if (!alive()) return;
    }
    if (L.hit) {
      lightCode("find-index", ["walk", "fetch"]);
      rowEl(L.hit.id).dataset.state = "hit";
      count.textContent = "1 row read";
      await pause(300);
      if (!alive()) return;
    }
    report(indexOut, L.hit ? "3 pages + 1 row read" : "3 pages read");
    status.className = `status ${L.hit ? "ok" : "bad"}`;
    status.innerHTML = L.hit ? `${svg("check")}Row ${L.hit.id}, after 3 pages` : `${svg("x")}Not in the leaf, so no match`;
  }

  input.addEventListener("input", reset);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    find();
  });
  modeEl.addEventListener("valuechange", (e) => {
    mode = (segValue(e) ?? mode) as typeof mode;
    reset();
  });
  findWrap.addEventListener("action", find);
  reset();
}

/* ---------- 02 Walk the B-tree ---------- */
{
  const root = byId("flow-walk");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { raw: "", email: "", L: null as Lookup | null };
  const light = (tag: string | string[] | null) => lightCode("walk", tag);
  const input = () => panel.querySelector("input");
  const chipText = () => short(disp(state.email), 12);
  const showTree = (pages: string[], hit: number | null = null) => {
    panel.innerHTML = `${label("Index", " <b>users_email_idx</b>")}${treeHtml()}`;
    litTree(panel, pages, hit);
  };
  const line = (text: string, kind = "", icon: "arrow" | "check" | "x" = "arrow") =>
    panel.insertAdjacentHTML("beforeend", `<div class="check-row ix-why ${kind} reveal">${svg(icon)}${esc(text)}</div>`);

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Write an email to look up",
      button: "Read the root",
      validate: () => input()!.reportValidity(),
      enter() {
        flow.active(null);
        panel.innerHTML = `${field("Email", "dewi@mail.test", state.raw)}<p class="ix-hint">Pick one from the table above, or one that isn't there</p>`;
        const el = input()!;
        el.addEventListener("input", () => (state.raw = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: "Reading the root…",
      caption: "The root splits every email into 3 ranges",
      button: "Read the inner page",
      async enter(ctx) {
        state.email = normalize(state.raw);
        const L = (state.L = lookup(state.email));
        light("root");
        flow.active("root");
        showTree(["root"]);
        await ctx.wait(500);
        line(why(ROOT.keys, state.email, L.r));
        await ctx.wait(600);
        await flow.move(ctx, "root", "inner", chipText(), "token");
        flow.active("inner");
      },
    },
    {
      pending: "Reading the inner page…",
      caption: "The inner page splits that range again",
      button: "Read the leaf",
      async enter(ctx) {
        const L = state.L!;
        light("inner");
        flow.active("inner");
        showTree(["root", `i${L.r}`]);
        await ctx.wait(500);
        line(why(INNERS[L.r].keys, state.email, L.c));
        await ctx.wait(600);
        await flow.move(ctx, "inner", "leaf", chipText(), "token");
        flow.active("leaf");
      },
    },
    {
      pending: "Reading the leaf…",
      caption: () => (state.L?.hit ? "The leaf has the email and the row it lives in" : "Not in the leaf, so it's not in the table"),
      button: () => (state.L?.hit ? "Read the row" : "Finish"),
      async enter(ctx) {
        const L = state.L!;
        const hit = L.hit;
        light(hit ? "leaf" : ["leaf", "miss"]);
        flow.active("leaf");
        showTree(["root", `i${L.r}`, `l${L.leaf}`], hit?.id ?? null);
        await ctx.wait(500);
        const keys = LEAVES[L.leaf].map((u) => disp(u.email)).join(", ");
        if (!hit) {
          line(`This leaf holds ${keys}. No ${disp(state.email)}`, "bad", "x");
          return;
        }
        line(`${disp(hit.email)} is here. It points to row ${hit.id}`, "ok", "check");
        await ctx.wait(600);
        await flow.move(ctx, "leaf", "table", `row ${hit.id}`, "ok");
        flow.active("table");
      },
    },
    {
      pending: "Reading the row…",
      caption: () => (state.L?.hit ? `One row read. A scan reads all ${USERS.length}` : `Done after 3 pages. A scan reads all ${USERS.length}`),
      button: "Start over",
      async enter(ctx) {
        const hit = state.L!.hit;
        if (!hit) {
          light("miss");
          flow.active(null);
          panel.innerHTML = `${label("Pages read")}<div class="compare" style="margin-top:0">
            <div><span class="lab">index</span><span class="val">3 pages</span></div>
            <div><span class="lab">table</span><span class="val">0 rows</span></div>
          </div>`;
          return;
        }
        light("table");
        flow.active("table");
        panel.innerHTML = `${label("Table", ` <b>users, row ${hit.id}</b>`)}<pre class="json reveal">${jsonHtml(hit)}</pre>`;
        await ctx.wait(700);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">index</span><span class="val">3 pages</span></div>
            <div><span class="lab">table</span><span class="val">1 row, the other ${USERS.length - 1} untouched</span></div>
          </div>`,
        );
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      if (i === 0) light(null);
      flow.node("table").toggleAttribute("data-dim", i >= 3 && !state.L?.hit);
    },
  });
  r.go(0);
}

/* ---------- 03 Inserts update every index ---------- */
{
  const input = byId("ins-input") as HTMLInputElement;
  const countEl = byId("ins-count");
  const land = byId("ins-land");
  const writes = byId("ins-writes");
  const total = byId("ins-total");
  const status = byId("ins-status");
  const wrap = byId("ins-wrap");
  const CAP = 3;
  const leaves = LEAVES.map((l) => l.map((u) => u.email));
  const taken = new Set(USERS.map((u) => u.email));
  let nextId = USERS.length + 1;
  let indexes = 1;

  function idle() {
    land.innerHTML = `<p class="ix-hint" style="margin:0">Insert a row to see where it goes</p>`;
    writes.innerHTML = "";
    total.textContent = "";
    status.className = "status";
    status.textContent = "";
    lightCode("insert", null);
  }

  const leafHtml = (keys: string[], fresh: string) =>
    `<span class="ix-leaf">${keys.map((k) => `<span${k === fresh ? ' class="new"' : ""}>${esc(disp(k))}</span>`).join("")}</span>`;

  function insert() {
    if (!input.reportValidity()) return;
    const email = normalize(input.value);
    if (taken.has(email)) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${esc(short(disp(email), 16))} is already there`;
      return;
    }
    taken.add(email);
    const id = nextId++;

    // The leaf whose first key is the last one at or below the email
    let li = 0;
    leaves.forEach((l, i) => {
      if (l[0] <= email) li = i;
    });
    const leaf = leaves[li];
    leaf.push(email);
    leaf.sort();
    const split = leaf.length > CAP ? [leaf.slice(0, 2), leaf.slice(2)] : null;
    if (split) leaves.splice(li, 1, ...split);

    const name = disp(email).split(/[^a-z0-9]/)[0] || "user";
    const pretty = name[0].toUpperCase() + name.slice(1);
    const rows: [string, string, number][] = [["users", `add row ${id} at the end`, 1]];
    if (indexes >= 1) rows.push(["users_email_idx", split ? "add to a full leaf, split it, fix the parent" : "add to a leaf, in sorted order", split ? 3 : 1]);
    if (indexes >= 3) {
      rows.push(["users_name_idx", `add ${short(pretty, 10)} to a leaf`, 1]);
      rows.push(["users_created_idx", "add to the last leaf", 1]);
    }
    const sum = rows.reduce((a, [, , w]) => a + w, 0);

    const emailRow = !indexes
      ? `<span class="val muted">no index, nothing else to update</span>`
      : `<span class="val ix-leaves">${(split ?? [leaf]).map((l) => leafHtml(l, email)).join("")}${split ? `<span class="ix-split">full, so it split</span>` : ""}</span>`;
    land.innerHTML = `<div class="compare" style="margin-top:0">
      <div><span class="lab">table</span><span class="val">row ${id}, at the end</span></div>
      <div><span class="lab">email idx</span>${emailRow}</div>
    </div>`;
    writes.innerHTML = rows
      .map(([what, how, w], i) => `<div class="reveal" style="--d:${i * 150}ms"><span class="lab">${what}</span><span>${how}</span><b>${w}</b></div>`)
      .join("");
    total.textContent = `${sum} for 1 row`;
    status.className = "status ok";
    status.innerHTML = `${svg("check")}Row ${id} in, ${sum} page ${sum === 1 ? "write" : "writes"}`;
    lightCode("insert", ["table", ...(indexes ? ["index"] : []), ...(split && indexes ? ["split"] : [])]);
    input.value = "";
    input.focus();
  }

  input.addEventListener("input", () => {
    if (status.classList.contains("bad")) {
      status.className = "status";
      status.textContent = "";
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    insert();
  });
  countEl.addEventListener("valuechange", (e) => {
    indexes = Number(segValue(e) ?? indexes);
    idle();
  });
  wrap.addEventListener("action", insert);
  idle();
}

/* ---------- 04 EXPLAIN: which index, if any ---------- */
{
  type Query = "email" | "name" | "like";
  const queryEl = byId("ex-query");
  const idxEl = byId("ex-idx");
  const sqlEl = byId("ex-sql");
  const planEl = byId("ex-plan");
  const status = byId("ex-status");
  const note = byId("ex-note");
  const noteText = note.querySelector("span")!;
  let query: Query = "email";
  let both = false;
  let first = true;

  const WHERE: Record<Query, string> = {
    email: "email = 'dewi@mail.test'",
    name: "name = 'Dewi'",
    like: "email LIKE '%@work.test'",
  };
  const ROWS: Record<Query, number> = { email: 1, name: 2, like: 5000 };

  function paint() {
    const index = query === "email" ? "users_email_idx" : query === "name" && both ? "users_name_idx" : null;
    const cond = query === "like" ? "email ~~ '%@work.test'::text" : `${WHERE[query].replace(/'(.*)'/, "'$1'::text")}`;
    sqlEl.innerHTML = `<span class="kw">EXPLAIN</span> SELECT * FROM users\nWHERE ${esc(WHERE[query])};`;
    planEl.innerHTML = index
      ? `<span class="ok">Index Scan</span> using ${index} on users  (cost=0.42..${query === "email" ? "8.44" : "12.46"} rows=${ROWS[query]})\n  Index Cond: (${esc(cond)})`
      : `<span class="bad">Seq Scan</span> on users  (cost=0.00..2084.00 rows=${ROWS[query]})\n  Filter: (${esc(cond)})`;
    status.className = `status ${index ? "ok" : "bad"}`;
    status.innerHTML = index ? `${svg("check")}Walks ${index}: about 4 pages` : `${svg("x")}Reads all 100,000 rows`;

    const why =
      query === "like"
        ? "The tree is sorted from the first letter. A leading % gives it nowhere to start"
        : query === "name" && !both
          ? "users_email_idx is sorted by email, so it can't find a name"
          : "";
    noteText.textContent = why;
    note.toggleAttribute("data-off", !why);

    lightCode("explain", [`q-${query}`, ...(index ? [index === "users_email_idx" ? "email-idx" : "name-idx"] : [])]);
    if (!first) flash(planEl);
    first = false;
  }

  queryEl.addEventListener("valuechange", (e) => {
    query = (segValue(e) ?? query) as Query;
    paint();
  });
  idxEl.addEventListener("valuechange", (e) => {
    both = (segValue(e) ?? (both ? "both" : "email")) === "both";
    paint();
  });
  paint();
}
