import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash } from "../../kit/util";
import { INSERT_BYTES, LSN0, UPDATE_BYTES, commitCost, fmtLsn, readAfterWrite, type Mode, type Route } from "./wal";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;

/* ---------- 01 One primary, one replica ---------- */
{
  const root = byId("flow-wal");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const L1 = LSN0 + INSERT_BYTES;
  const L2 = L1 + UPDATE_BYTES;
  type S = { p: number; r: number; pRow: string | null; rRow: string | null };
  const light = (tag: string | string[] | null) => {
    lightCode("app", tag);
    lightCode("wal", tag);
  };

  function show(s: S) {
    const val = (v: string | null, other: string | null) =>
      v === null ? `<span class="val rp-muted">${F.noRow}</span>` : `<span class="val${v !== other ? " rp-stale" : ""}">'${v}'</span>`;
    const lag = s.p - s.r;
    panel.innerHTML = `<div class="rp-table">
        <span class="lab"></span><span class="lab">${T.page.primary}</span><span class="lab">${T.page.replica}</span>
        <span class="lab">LSN</span><span class="val">${fmtLsn(s.p)}</span><span class="val${lag ? " rp-stale" : ""}">${fmtLsn(s.r)}</span>
        <span class="lab">${F.order}</span>${val(s.pRow, s.pRow)}${val(s.rRow, s.pRow)}
      </div>
      <div class="compare">
        <div><span class="lab">${F.lag}</span><span class="val${lag ? " rp-stale" : " rp-ok"}">${lag ? F.behind(lag) : F.caughtUp}</span></div>
      </div>`;
  }

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.write,
      enter() {
        light(null);
        flow.active(null);
        show({ p: LSN0, r: LSN0, pRow: null, rRow: null });
      },
    },
    {
      pending: F.writing,
      caption: F.committed,
      button: F.ship,
      async enter(ctx) {
        light("insert");
        flow.active("app");
        show({ p: LSN0, r: LSN0, pRow: null, rRow: null });
        await flow.move(ctx, "app", "primary", "INSERT 42");
        flow.active("primary");
        show({ p: L1, r: LSN0, pRow: "pending", rRow: null });
        await flow.move(ctx, "primary", "app", "COMMIT", "ok");
        flow.active("app");
      },
    },
    {
      pending: F.shipping,
      caption: F.replayedCap,
      button: F.readReplica,
      async enter(ctx) {
        light("ship");
        flow.active("primary");
        show({ p: L1, r: LSN0, pRow: "pending", rRow: null });
        await flow.move(ctx, "primary", "replica", `WAL ${fmtLsn(LSN0)}`, "token");
        flow.active("replica");
        show({ p: L1, r: L1, pRow: "pending", rRow: "pending" });
      },
    },
    {
      pending: F.reading,
      caption: F.readOk,
      button: F.updateRead,
      async enter(ctx) {
        light("read");
        flow.active("app");
        show({ p: L1, r: L1, pRow: "pending", rRow: "pending" });
        await flow.move(ctx, "app", "replica", "SELECT 42");
        flow.active("replica");
        await flow.move(ctx, "replica", "app", "'pending'", "ok");
        flow.active("app");
      },
    },
    {
      pending: F.writing,
      caption: F.stale,
      button: F.catchUp,
      async enter(ctx) {
        light("update");
        flow.active("app");
        show({ p: L1, r: L1, pRow: "pending", rRow: "pending" });
        await flow.move(ctx, "app", "primary", "UPDATE 42");
        flow.active("primary");
        show({ p: L2, r: L1, pRow: "paid", rRow: "pending" });
        await flow.move(ctx, "primary", "app", "COMMIT", "ok");
        light("read");
        await flow.move(ctx, "app", "replica", "SELECT 42");
        flow.active("replica");
        await flow.move(ctx, "replica", "app", "'pending'", "bad");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(false, "clock", F.staleRow));
      },
    },
    {
      pending: F.catchingUp,
      caption: F.caughtUpCap,
      button: F.startOver,
      async enter(ctx) {
        light("ship");
        flow.active("primary");
        show({ p: L2, r: L1, pRow: "paid", rRow: "pending" });
        await flow.move(ctx, "primary", "replica", `WAL ${fmtLsn(L1)}`, "token");
        flow.active("replica");
        show({ p: L2, r: L2, pRow: "paid", rRow: "paid" });
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Read right after a write ---------- */
{
  const input = byId("lag-name") as HTMLInputElement;
  const lagNow = byId("lag-lag-now");
  const readNow = byId("lag-read-now");
  const time = byId("lag-time");
  const out = byId("lag-out");
  const status = byId("lag-status");
  const L = T.lag;
  let saved: string | null = null;
  let lag = 300;
  let readAt = 100;
  let route: Route = "replica";

  function paint() {
    const r = readAfterWrite(route, lag, readAt);
    lagNow.textContent = L.at(lag);
    readNow.textContent = L.at(readAt);
    time.style.setProperty("--lag", String(lag / 1000));
    time.style.setProperty("--applied", String(lag / 10));
    time.style.setProperty("--read", String(r.answeredAt / 10));
    time.classList.toggle("waited", r.answeredAt > readAt);

    const now = saved ?? L.before;
    const replicaHas = saved && r.answeredAt >= lag ? saved : L.before;
    const seen = r.server === "primary" ? now : replicaHas;
    const stale = seen !== now;
    out.innerHTML = `
      <div><span class="lab">${L.primaryHas}</span><span class="val">'${esc(now)}'</span></div>
      <div><span class="lab">${L.replicaHas}</span><span class="val${replicaHas !== now ? " rp-stale" : ""}">'${esc(replicaHas)}'</span></div>
      <div><span class="lab">${L.youSee}</span><span class="val${stale ? " bad" : ""}">'${esc(seen)}' <span class="rp-muted">${r.server}</span></span></div>
      <div><span class="lab">${L.answered}</span><span class="val">${L.at(r.answeredAt)}</span></div>`;

    if (!saved) {
      status.className = "status";
      status.textContent = L.notSaved;
      lightCode("read", null);
      lightCode("lsn-wait", null);
      return;
    }
    if (stale) {
      status.className = "status bad";
      status.innerHTML = `${svg("clock")}${L.stale(lag - readAt)}`;
    } else if (route === "primary") {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${L.fromPrimary}`;
    } else if (r.answeredAt > readAt) {
      status.className = "status ok";
      status.innerHTML = `${svg("timer")}${L.waited(r.answeredAt - readAt)}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${L.fresh}`;
    }
    lightCode("read", ["write", route]);
    lightCode("lsn-wait", route === "wait" ? "wait" : null);
  }

  function save() {
    const name = input.value.trim();
    if (!name) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${L.needName}`;
      return;
    }
    saved = name;
    paint();
    flash(out);
  }

  const num = (e: Event) => Number((e as CustomEvent<{ value: number }>).detail.value);
  byId("lag-lag").addEventListener("valuechange", (e) => {
    lag = num(e);
    paint();
  });
  byId("lag-read").addEventListener("valuechange", (e) => {
    readAt = num(e);
    paint();
  });
  byId("lag-route").addEventListener("valuechange", (e) => {
    route = ((e as CustomEvent<{ value: string | null }>).detail.value ?? route) as Route;
    paint();
  });
  byId("lag-save").addEventListener("action", save);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    save();
  });
  paint();
}

/* ---------- 03 The primary crashes ---------- */
{
  const root = byId("flow-fail");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const X = T.fail;
  const state = { mode: "async" as Mode };
  const light = (tag: string | string[] | null) => lightCode("config", tag);
  const sync = () => state.mode === "sync";

  // What each server holds. `p` null means the primary is down.
  const show = (p: boolean | null, r: boolean, pLabel = T.page.primary, rLabel = T.page.replica) => {
    const has = (v: boolean) => (v ? `<span class="val rp-ok">${X.has}</span>` : `<span class="val rp-muted">${X.missing}</span>`);
    panel.innerHTML = `<div class="compare" style="margin-top:0">
      <div><span class="lab">${pLabel}</span>${p === null ? `<span class="val bad">${X.down}</span>` : has(p)}</div>
      <div><span class="lab">${rLabel}</span>${has(r)}</div>
    </div>`;
  };

  const steps: Step[] = [
    {
      caption: X.intro,
      button: X.commit,
      enter() {
        light(state.mode);
        flow.active(null);
        panel.innerHTML = `
          <ui-field class="field">
            <ui-field-label>${X.mode}</ui-field-label>
            <ui-segmented-control default-value="${state.mode}" data-mode>
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="async">${X.async}</ui-segmented-control-item>
              <ui-segmented-control-item value="sync">${X.sync}</ui-segmented-control-item>
            </ui-segmented-control>
          </ui-field>
          <p class="rp-hint" data-cost>${X.took(commitCost(state.mode).ms)}</p>`;
        panel.querySelector("[data-mode]")!.addEventListener("valuechange", (e) => {
          state.mode = ((e as CustomEvent<{ value: string | null }>).detail.value ?? state.mode) as Mode;
          panel.querySelector("[data-cost]")!.textContent = X.took(commitCost(state.mode).ms);
          light(state.mode);
        });
      },
    },
    {
      pending: X.committing,
      caption: () => (sync() ? X.syncCommitted : X.asyncCommitted),
      button: X.crash,
      async enter(ctx) {
        light(state.mode);
        flow.active("app");
        show(false, false);
        await flow.move(ctx, "app", "primary", "INSERT 43");
        flow.active("primary");
        show(true, false);
        if (sync()) {
          await flow.move(ctx, "primary", "replica", "WAL record", "token");
          flow.active("replica");
          show(true, true);
          await flow.move(ctx, "replica", "primary", "flushed", "ok");
          flow.active("primary");
        }
        await flow.move(ctx, "primary", "app", "COMMIT", "ok");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", `<p class="rp-hint reveal">${X.took(commitCost(state.mode).ms)}</p>`);
      },
    },
    {
      pending: X.crashing,
      caption: () => (sync() ? X.syncKept : X.asyncLost),
      button: X.promote,
      async enter(ctx) {
        light(state.mode);
        flow.active(null);
        show(true, sync());
        await ctx.wait(600);
        show(null, sync());
        panel.insertAdjacentHTML("beforeend", row(sync(), sync() ? "check" : "x", sync() ? X.syncKept : X.asyncLost));
      },
    },
    {
      pending: X.promoting,
      caption: () => (sync() ? X.syncThere : X.asyncGone),
      button: X.startOver,
      async enter(ctx) {
        const ok = commitCost(state.mode).survives;
        light(state.mode);
        flow.active("replica");
        show(null, ok, X.oldPrimary, X.newPrimary);
        await ctx.wait(500);
        await flow.move(ctx, "app", "replica", "SELECT 43");
        await flow.move(ctx, "replica", "app", ok ? "1 row" : "0 rows", ok ? "ok" : "bad");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(ok, ok ? "check" : "x", ok ? X.syncThere : X.asyncGone));
        if (ok) panel.insertAdjacentHTML("beforeend", `<p class="note reveal">${svg("warning")}${X.tradeoff}</p>`);
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      flow.node("primary").toggleAttribute("data-dim", i >= 2);
    },
  }).go(0);
}

