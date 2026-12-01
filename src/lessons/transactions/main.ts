import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { START, exec, fresh, ownView, prompt, race, sql, total, type Accounts, type Db, type Stmt } from "./bank";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const TOTAL = total(START);

const row = (ok: boolean, icon: IconName, text: string, delay = 0) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${delay}ms">${svg(icon)}${text}</div>`;

// Accounts as a small grid: one column per view. A value that differs from `base` is marked.
function table(cols: [string, Accounts][], base: Accounts = START) {
  const head = `<span class="lab">${T.flow.account}</span>${cols.map(([h]) => `<span class="lab">${h}</span>`).join("")}`;
  const line = (who: "ana" | "budi") =>
    `<span class="lab">${who}</span>${cols.map(([, a]) => `<span class="val${a[who] !== base[who] ? " chg" : ""}">${a[who]}</span>`).join("")}`;
  const sum = `<span class="lab">${T.flow.total}</span>${cols.map(([, a]) => `<span class="val${total(a) !== TOTAL ? " bad" : ""}">${total(a)}</span>`).join("")}`;
  return `<div class="tx-table" style="--cols:${cols.length}">${head}${line("ana")}${line("budi")}${sum}</div>`;
}

/* ---------- 01 A transfer that crashes halfway ---------- */
{
  const root = byId("flow-transfer");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const AMOUNT = 300;
  const debited: Accounts = { ana: START.ana - AMOUNT, budi: START.budi };
  const done: Accounts = { ana: START.ana - AMOUNT, budi: START.budi + AMOUNT };
  const light = (tag: string | string[] | null) => {
    lightCode("transfer", tag);
    lightCode("database", tag);
  };
  const show = (cols: [string, Accounts][]) => (panel.innerHTML = table(cols));

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.debit,
      enter() {
        light(null);
        flow.active(null);
        show([[F.committed, START]]);
      },
    },
    {
      pending: F.sending,
      caption: F.autoCommitted,
      button: F.credit,
      async enter(ctx) {
        light("auto-debit");
        flow.active("app");
        show([[F.committed, START]]);
        await flow.move(ctx, "app", "db", "UPDATE ana -300");
        flow.active("db");
        show([[F.committed, debited]]);
        await flow.move(ctx, "db", "app", "UPDATE 1", "ok");
        flow.active("app");
      },
    },
    {
      pending: F.crashing,
      caption: F.crashed,
      button: F.tryTx,
      async enter(ctx) {
        light("auto-credit");
        flow.active(null);
        show([[F.committed, debited]]);
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.appCrashed));
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", row(false, "warning", F.missing(AMOUNT)));
      },
    },
    {
      pending: F.sending,
      caption: F.inTx,
      button: F.crashAgain,
      async enter(ctx) {
        light("tx-debit");
        flow.active("app");
        show([[F.committed, START]]);
        await flow.move(ctx, "app", "db", "BEGIN");
        flow.active("db");
        await flow.move(ctx, "app", "db", "UPDATE ana -300");
        show([
          [F.committed, START],
          [F.insideTx, debited],
        ]);
      },
    },
    {
      pending: F.crashing,
      caption: F.rolledBack,
      button: F.runToEnd,
      async enter(ctx) {
        light("tx-crash");
        flow.active("db");
        show([
          [F.committed, START],
          [F.insideTx, debited],
        ]);
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.connLost));
        await ctx.wait(900);
        show([[F.committed, START]]);
        panel.insertAdjacentHTML("beforeend", row(true, "rotate-ccw", F.discarded));
      },
    },
    {
      pending: F.committing,
      caption: F.allCommitted,
      button: F.startOver,
      async enter(ctx) {
        light(["tx-debit", "tx-credit"]);
        flow.active("app");
        show([[F.committed, START]]);
        await flow.move(ctx, "app", "db", "BEGIN · UPDATE ×2");
        flow.active("db");
        show([
          [F.committed, START],
          [F.insideTx, done],
        ]);
        await ctx.wait(400);
        light("tx-commit");
        await flow.move(ctx, "app", "db", "COMMIT");
        await flow.move(ctx, "db", "wal", "WAL record", "token");
        flow.active("wal");
        panel.insertAdjacentHTML("beforeend", row(true, "hard-drive", F.walFirst));
        await flow.move(ctx, "wal", "db", "flushed", "ok");
        flow.active("db");
        show([[F.committed, done]]);
        await flow.move(ctx, "db", "app", "COMMIT", "ok");
        flow.active("app");
        const acid = [F.atomic, F.consistent, F.isolated, F.durable];
        panel.insertAdjacentHTML("beforeend", acid.map((text, k) => row(true, "check", text, k * 150)).join(""));
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      flow.node("app").toggleAttribute("data-dim", i === 2 || i === 4);
      flow.node("wal").toggleAttribute("data-dim", i !== 5);
    },
  }).go(0);
}

/* ---------- 02 Run a transfer yourself ---------- */
{
  const slider = byId("tx-slider");
  const amountEl = byId("tx-amount");
  const term = byId("tx-term");
  const committedEl = byId("tx-committed");
  const ownEl = byId("tx-own");
  const status = byId("tx-status");
  const C = T.console;
  const MAX_LINES = 12;
  let db: Db = fresh();
  let amount = 300;
  let lines: string[] = [];

  const view = (a: Accounts, base: Accounts, dead = false) =>
    `<div class="compare${dead ? " tx-dead" : ""}" style="margin-top:0">
      <div><span class="lab">ana</span><span class="val${a.ana !== base.ana ? " tx-chg" : ""}">${a.ana}</span></div>
      <div><span class="lab">budi</span><span class="val${a.budi !== base.budi ? " tx-chg" : ""}">${a.budi}</span></div>
      <div><span class="lab">${T.flow.total}</span><span class="val${total(a) !== TOTAL ? " bad" : ""}">${total(a)}</span></div>
    </div>`;

  function paint() {
    term.innerHTML = lines.length ? lines.join("\n") : `<span class="tx-muted">${C.empty}</span>`;
    committedEl.innerHTML = view(db.committed, START);
    ownEl.innerHTML = view(ownView(db), db.committed, db.tx?.aborted);
    const sum = total(db.committed);
    if (db.tx?.aborted) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${C.aborted}`;
    } else if (sum !== TOTAL) {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${sum < TOTAL ? C.lost(sum) : C.madeUp(sum)}`;
    } else if (db.tx) {
      status.className = "status";
      status.innerHTML = `${svg("lock")}${C.inTx}`;
    } else if (lines.length) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${C.balanced}`;
    } else {
      status.className = "status";
      status.textContent = "";
    }
  }

  function run(name: string) {
    const stmt: Stmt =
      name === "debit"
        ? { kind: "update", who: "ana", delta: -amount }
        : name === "credit"
          ? { kind: "update", who: "budi", delta: amount }
          : { kind: name as "begin" | "commit" | "rollback" };
    const before = db;
    const { db: after, reply } = exec(db, stmt);
    db = after;
    lines.push(`<span class="tx-muted">${prompt(before)}</span> ${esc(sql(stmt))}`);
    if (reply.warning) lines.push(`<span class="tx-warn">WARNING:  ${esc(reply.warning)}</span>`);
    if (reply.error) lines.push(`<span class="tx-bad">ERROR:  ${esc(reply.error)}</span>`);
    if (reply.tag) lines.push(`<span class="tx-ok">${reply.tag}</span>`);
    lines = lines.slice(-MAX_LINES);
    paint();
    flash(committedEl);
    lightCode("session", reply.error?.includes("check") ? [name, "check"] : name);
  }

  document.querySelectorAll<HTMLElement>("#console [data-stmt]").forEach((b) => b.addEventListener("action", () => run(b.dataset.stmt!)));
  slider.addEventListener("valuechange", (e) => {
    amount = Number((e as CustomEvent<{ value: number }>).detail.value);
    amountEl.textContent = String(amount);
  });
  byId("tx-reset").addEventListener("action", () => {
    db = fresh();
    lines = [];
    paint();
    lightCode("session", null);
  });
  paint();
}

/* ---------- 03 Two withdrawals at once ---------- */
{
  const root = byId("flow-race");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const R = T.race;
  const state = { lock: false };
  const light = (tag: string | string[] | null) => lightCode("withdraw", tag);
  const readTags = () => (state.lock ? ["read", "lock"] : "read");
  const select = () => (state.lock ? "SELECT … FOR UPDATE" : "SELECT balance");
  type View = { bal: number; a: number | null; b: number | null; lock: string };

  const show = (v: View) => {
    const cell = (n: number | null) => (n === null ? `<span class="val tx-muted">${R.notYet}</span>` : `<span class="val">${n}</span>`);
    panel.innerHTML = `${label("accounts", ` <b>WHERE id = '${R.row}'</b>`)}<div class="compare" style="margin-top:0">
      <div><span class="lab">balance</span><span class="val tx-bal">${v.bal}</span></div>
      <div><span class="lab">${R.aRead}</span>${cell(v.a)}</div>
      <div><span class="lab">${R.bRead}</span>${cell(v.b)}</div>
      ${state.lock ? `<div><span class="lab">${R.lock}</span><span class="val">${v.lock}</span></div>` : ""}
    </div>`;
  };

  const steps: Step[] = [
    {
      caption: R.intro,
      button: R.aReads,
      enter() {
        light(null);
        flow.active(null);
        panel.innerHTML = `
          <ui-field class="field">
            <ui-field-label>${R.readWith}</ui-field-label>
            <ui-segmented-control default-value="${state.lock ? "lock" : "plain"}" data-mode>
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="plain">SELECT</ui-segmented-control-item>
              <ui-segmented-control-item value="lock">SELECT … FOR UPDATE</ui-segmented-control-item>
            </ui-segmented-control>
          </ui-field>
          <div class="compare" style="margin-top:20px">
            <div><span class="lab">balance</span><span class="val">500</span></div>
            <div><span class="lab">${T.page.sessionA}</span><span class="val">-100</span></div>
            <div><span class="lab">${T.page.sessionB}</span><span class="val">-50</span></div>
          </div>`;
        panel.querySelector("[data-mode]")!.addEventListener("valuechange", (e) => {
          state.lock = (e as CustomEvent<{ value: string | null }>).detail.value === "lock";
        });
      },
    },
    {
      pending: R.reading,
      caption: () => (state.lock ? R.aReadLock : R.aReadPlain),
      button: R.bReads,
      async enter(ctx) {
        const r = race(state.lock);
        light(readTags());
        flow.active("a");
        show({ bal: 500, a: null, b: null, lock: R.free });
        await flow.move(ctx, "a", "db", select());
        flow.active("db");
        show({ bal: 500, a: r.aRead, b: null, lock: R.heldBy("A") });
        await flow.move(ctx, "db", "a", String(r.aRead), "ok");
        flow.active("a");
      },
    },
    {
      pending: R.reading,
      caption: () => (state.lock ? R.bWaits : R.bReadPlain),
      button: R.aWrites,
      async enter(ctx) {
        const r = race(state.lock);
        const lock = R.heldBy("A");
        light(readTags());
        flow.active("b");
        show({ bal: 500, a: r.aRead, b: null, lock });
        await flow.move(ctx, "b", "db", select());
        flow.active("db");
        if (state.lock) {
          show({ bal: 500, a: r.aRead, b: null, lock: `${lock}, ${R.waiting}` });
          panel.insertAdjacentHTML("beforeend", row(false, "clock", R.waiting));
          return;
        }
        show({ bal: 500, a: r.aRead, b: r.bRead, lock });
        await flow.move(ctx, "db", "b", String(r.bRead), "ok");
        flow.active("b");
      },
    },
    {
      pending: R.writing,
      caption: () => (state.lock ? R.aWroteLock : R.aWrotePlain),
      button: R.bWrites,
      async enter(ctx) {
        const r = race(state.lock);
        light("write");
        flow.active("a");
        show({ bal: 500, a: r.aRead, b: null, lock: R.heldBy("A") });
        await flow.move(ctx, "a", "db", `SET balance = ${r.aWrite}`);
        flow.active("db");
        await flow.move(ctx, "a", "db", "COMMIT");
        if (!state.lock) {
          show({ bal: r.aWrite, a: r.aRead, b: r.bRead, lock: R.free });
          return;
        }
        show({ bal: r.aWrite, a: r.aRead, b: null, lock: R.heldBy("B") });
        await flow.move(ctx, "db", "b", String(r.bRead), "ok");
        flow.active("b");
        show({ bal: r.aWrite, a: r.aRead, b: r.bRead, lock: R.heldBy("B") });
      },
    },
    {
      pending: R.writing,
      caption: () => (state.lock ? R.bWroteLock : R.bWrotePlain),
      button: R.startOver,
      async enter(ctx) {
        const r = race(state.lock);
        light("write");
        flow.active("b");
        show({ bal: r.aWrite, a: r.aRead, b: r.bRead, lock: R.heldBy("B") });
        await flow.move(ctx, "b", "db", `SET balance = ${r.bWrite}`, state.lock ? "" : "bad");
        flow.active("db");
        await flow.move(ctx, "b", "db", "COMMIT");
        show({ bal: r.final, a: r.aRead, b: r.bRead, lock: R.free });
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">${R.final}</span><span class="val${r.final === r.expected ? "" : " bad"}">${r.final}</span></div>
            <div><span class="lab">${R.shouldBe}</span><span class="val">${r.expected}</span></div>
          </div>`,
        );
        await ctx.wait(500);
        const ok = r.final === r.expected;
        panel.insertAdjacentHTML("beforeend", row(ok, ok ? "check" : "x", ok ? R.bothCount : R.lostUpdate(r.final - r.expected)));
        if (!ok) panel.insertAdjacentHTML("beforeend", `<p class="note reveal">${svg("warning")}${R.atomicNote}</p>`);
      },
    },
  ];
  runner(root, steps).go(0);
}
