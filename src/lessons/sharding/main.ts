import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash } from "../../kit/util";
import { RANGE, SEED, SHARDS, SHARD_MS, counts, hashShard, hex, mix, moved, plan, type Query, type Scheme, type User } from "./shard";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;

/* ---------- 01 Route a row to its shard ---------- */
{
  const root = byId("flow-route");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const state = { raw: "", id: 0 };
  const light = (tag: string | null) => lightCode("router", tag);
  const input = () => panel.querySelector("input");
  const taken = new Set(SEED.map((u) => u.id));
  const users = () => [...SEED, { id: state.id, name: "Fajar" }];

  // The three shards and the rows on each. `lit` shards are the ones the router talks to.
  function shards(list: User[], lit: number[], hit: (u: User) => boolean = () => false) {
    const boxes = Array.from({ length: SHARDS }, (_, s) => {
      const mine = list.filter((u) => hashShard(u.id, SHARDS) === s);
      const chips = mine
        .map((u) => `<span class="sh-chip${hit(u) ? " hit" : ""}${u.id === state.id ? " new" : ""}">${u.id} <i>${esc(u.name)}</i></span>`)
        .join("");
      return `<div class="sh-box"${lit.includes(s) ? " data-lit" : lit.length ? " data-dim" : ""}><span class="sh-name">${F.shard(s)}</span><div class="sh-chips">${chips}</div></div>`;
    });
    return `<div class="sh-three">${boxes.join("")}</div>`;
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.route,
      validate() {
        const el = input()!;
        const n = Number(el.value.trim());
        el.setCustomValidity(taken.has(n) ? F.taken(n) : "");
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active(null);
        panel.innerHTML = `<ui-field class="field"><ui-field-label>${F.userId}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" inputmode="numeric" pattern="[1-9][0-9]{0,2}" value="${esc(state.raw)}" placeholder="7" maxlength="3" autocomplete="off" required /></ui-input></ui-field>
          <p class="sh-hint">${F.hint}</p>${shards(SEED, [])}`;
        const el = input()!;
        el.addEventListener("input", () => {
          state.raw = el.value;
          el.setCustomValidity("");
        });
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: F.routing,
      caption: () => F.routed(state.id, hashShard(state.id, SHARDS)),
      button: F.read,
      async enter(ctx) {
        state.id = Number(state.raw.trim());
        const id = state.id;
        const h = mix(id);
        const s = h % SHARDS;
        light("route");
        flow.active("app");
        panel.innerHTML = shards(SEED, []);
        await flow.move(ctx, "app", "router", `INSERT ${id}`);
        flow.active("router");
        panel.insertAdjacentHTML(
          "afterbegin",
          `<div class="compare reveal" style="margin:0 0 20px">
            <div><span class="lab">hash</span><span class="val">murmur3(${id}) = 0x${hex(h)} = ${h}</span></div>
            <div><span class="lab">shard</span><span class="val">${h} % ${SHARDS} = <b class="sh-pick">${s}</b></span></div>
          </div>`,
        );
        await ctx.wait(900);
        await flow.move(ctx, "router", "shards", F.shard(s), "token");
        flow.active("shards");
        panel.querySelector(".sh-three")!.outerHTML = shards(users(), [s]);
      },
    },
    {
      pending: F.reading,
      caption: F.readOne,
      button: F.byName,
      async enter(ctx) {
        const id = state.id;
        const s = hashShard(id, SHARDS);
        light("read");
        flow.active("app");
        panel.innerHTML = shards(users(), []);
        await flow.move(ctx, "app", "router", `SELECT id = ${id}`);
        flow.active("router");
        await flow.move(ctx, "router", "shards", F.shard(s), "token");
        flow.active("shards");
        panel.innerHTML = shards(users(), [s], (u) => u.id === id);
        await flow.move(ctx, "shards", "app", "1 row", "ok");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.oneAsked));
      },
    },
    {
      pending: F.asking,
      caption: F.scatter,
      button: F.startOver,
      async enter(ctx) {
        const all = Array.from({ length: SHARDS }, (_, i) => i);
        const isDewi = (u: User) => u.name === "Dewi";
        const found = users().filter(isDewi).length;
        light("scatter");
        flow.active("app");
        panel.innerHTML = shards(users(), []);
        await flow.move(ctx, "app", "router", "name = 'Dewi'");
        flow.active("router");
        await flow.move(ctx, "router", "shards", `× ${SHARDS}`, "token");
        flow.active("shards");
        panel.innerHTML = shards(users(), all, isDewi);
        await flow.move(ctx, "shards", "router", `${SHARDS} answers`, "ok");
        flow.active("router");
        await flow.move(ctx, "router", "app", `${found} rows`, "ok");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(true, "layers", F.merged(found, SHARDS)));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Range vs hash ---------- */
{
  const barsEl = byId("split-bars");
  const totalEl = byId("split-total");
  const nNow = byId("split-n-now");
  const status = byId("split-status");
  const movedEl = byId("split-moved");
  const noteEl = byId("split-note");
  const S = T.split;
  const SEEDED = 60;
  const BATCH = 10;
  const seed = () => Array.from({ length: SEEDED }, (_, i) => i + 1);
  let scheme: Scheme = "range";
  let n = 3;
  let ids = seed();
  let batch: number[] = [];
  let movedText = "";

  const span = (s: number) => (s === n - 1 ? S.idsUp(s * RANGE + 1) : S.ids(s * RANGE + 1, (s + 1) * RANGE));

  function paint() {
    const c = counts(scheme, ids, n);
    const fresh = counts(scheme, batch, n);
    const max = Math.max(...c, 1);
    nNow.textContent = String(n);
    totalEl.textContent = `${ids.length} ${S.rows}`;
    barsEl.style.setProperty("--n", String(n));
    barsEl.innerHTML = c
      .map(
        (k, s) => `<div class="sh-bar"${fresh[s] === BATCH && batch.length ? " data-hot" : ""}>
          <span class="sh-plus">${fresh[s] ? `+${fresh[s]}` : ""}</span>
          <div class="sh-col"><span class="sh-fill" style="--f:${k / max}"></span></div>
          <b>${k}</b>
          <span class="sh-lab">${T.flow.shard(s)}</span>
          ${scheme === "range" ? `<span class="sh-sub">${span(s)}</span>` : ""}
        </div>`,
      )
      .join("");

    if (!batch.length) {
      status.className = "status";
      status.textContent = S.idle;
    } else {
      const hit = fresh.filter((k) => k > 0).length;
      const hot = fresh.indexOf(BATCH);
      status.className = `status ${hot >= 0 ? "bad" : "ok"}`;
      status.innerHTML = hot >= 0 ? `${svg("thermometer")}${S.hot(hot)}` : `${svg("check")}${S.spread(hit, n)}`;
    }
    movedEl.textContent = movedText;
    noteEl.textContent = scheme === "range" ? S.rangeNote : S.hashNote;
    lightCode("split", scheme);
  }

  byId("split-scheme").addEventListener("valuechange", (e) => {
    scheme = (segValue(e) ?? scheme) as Scheme;
    movedText = "";
    paint();
  });
  byId("split-n").addEventListener("valuechange", (e) => {
    const to = Number((e as CustomEvent<{ value: number }>).detail.value);
    if (to === n) return;
    movedText = S.moved(moved(scheme, ids, n, to), ids.length, n, to);
    n = to;
    paint();
    flash(movedEl);
  });
  byId("split-insert").addEventListener("action", () => {
    const from = ids.length + 1;
    batch = Array.from({ length: BATCH }, (_, i) => from + i);
    ids = [...ids, ...batch];
    movedText = "";
    paint();
  });
  byId("split-reset").addEventListener("action", () => {
    ids = seed();
    batch = [];
    movedText = "";
    paint();
  });
  paint();
}

/* ---------- 03 One shard or all of them ---------- */
{
  const shardsEl = byId("q-shards");
  const out = byId("q-out");
  const status = byId("q-status");
  const note = byId("q-note");
  const Q = T.query;
  const N = SHARD_MS.length;
  let q: Query = "key";

  function paint() {
    const p = plan(q);
    const slowest = Math.max(...p.shards.map((s) => SHARD_MS[s]));
    shardsEl.innerHTML = SHARD_MS.map((ms, s) => {
      const asked = p.shards.includes(s);
      const slow = asked && !p.single && ms === slowest;
      return `<div class="sh-box"${asked ? " data-lit" : " data-dim"}${slow ? " data-slow" : ""}><span class="sh-name">${T.flow.shard(s)}</span><span class="sh-ms">${Q.ms(ms)}</span></div>`;
    }).join("");
    out.innerHTML = `
      <div><span class="lab">${Q.asked}</span><span class="val">${Q.of(p.shards.length, N)}</span></div>
      <div><span class="lab">${Q.answer}</span><span class="val${p.single ? "" : " sh-warn"}">${Q.ms(p.ms)}</span></div>`;
    status.className = `status ${p.single ? "ok" : "bad"}`;
    status.innerHTML = `${svg(p.single ? "check" : "split")}${Q[q]}`;
    note.querySelector("span")!.textContent = Q.slowNote;
    note.toggleAttribute("data-off", p.single);
    lightCode("queries", q);
    flash(out);
  }

  byId("q-input").addEventListener("valuechange", (e) => {
    q = (segValue(e) ?? q) as Query;
    paint();
  });
  paint();
}

