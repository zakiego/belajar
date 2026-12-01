import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { flash, label, reducedMotion } from "../../kit/util";
import { MAX_CONNECTIONS, RESERVED, ROUND_TRIPS, RTT_MS, connections, schedule, stateAt, type Phase, type Slot } from "./pool";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const sliderValue = (e: Event) => Number((e as CustomEvent<{ value: number }>).detail.value);
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;

/* ---------- 01 What a new connection costs ---------- */
{
  const root = byId("flow-connect");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const ALL: Phase[] = ["tcp", "tls", "auth", "query"];
  const light = (tag: string | string[] | null) => {
    lightCode("connect", tag);
    lightCode("wire", tag);
  };

  // Round trips paid so far, one line per phase, newest one rising in.
  function ledger(phases: Phase[], fresh?: Phase) {
    const lines = phases
      .map((p) => {
        const cls = p === fresh ? ` class="reveal"` : "";
        return `<span${cls}>${F[p]}</span><span${cls}>${ROUND_TRIPS[p]}</span><span${cls}>${ROUND_TRIPS[p] * RTT_MS} ms</span>`;
      })
      .join("");
    const trips = phases.reduce((n, p) => n + ROUND_TRIPS[p], 0);
    return `${label(F.rtt(RTT_MS))}<div class="cp-ledger">
      <span class="lab">${F.phase}</span><span class="lab">${F.trips}</span><span class="lab">${F.time}</span>
      ${lines}
      <span class="lab">${F.total}</span><b>${trips}</b><b>${trips * RTT_MS} ms</b>
    </div>`;
  }
  const upTo = (p: Phase) => ALL.slice(0, ALL.indexOf(p) + 1);

  // One phase: a message out, the answer back. The ledger counts every round trip it took.
  async function phase(ctx: Ctx, p: Phase, out: string, back: string) {
    light(p);
    flow.active("app");
    panel.innerHTML = ledger(upTo(p).slice(0, -1));
    await flow.move(ctx, "app", "db", out);
    flow.active("db");
    await flow.move(ctx, "db", "app", back, "ok");
    flow.active("app");
    panel.innerHTML = ledger(upTo(p), p);
  }

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.open,
      enter() {
        light(null);
        flow.active(null);
        panel.innerHTML = ledger([]);
      },
    },
    {
      pending: F.connecting,
      caption: F.tcpDone,
      button: F.startTls,
      async enter(ctx) {
        await phase(ctx, "tcp", "SYN", "SYN-ACK");
      },
    },
    {
      pending: F.connecting,
      caption: F.tlsDone,
      button: F.login,
      async enter(ctx) {
        await phase(ctx, "tls", "SSLRequest…", "'S' … Finished");
      },
    },
    {
      pending: F.connecting,
      caption: F.authDone,
      button: F.runQuery,
      async enter(ctx) {
        await phase(ctx, "auth", "StartupMessage…", "AuthenticationOk");
        panel.insertAdjacentHTML("beforeend", row(true, "cpu", F.forked));
      },
    },
    {
      pending: F.querying,
      caption: F.queryDone,
      button: F.usePool,
      async enter(ctx) {
        await phase(ctx, "query", "SELECT …", "DataRow");
        const setup = ROUND_TRIPS.tcp + ROUND_TRIPS.tls + ROUND_TRIPS.auth;
        panel.insertAdjacentHTML("beforeend", row(false, "clock", F.setupShare(setup, setup + ROUND_TRIPS.query)));
      },
    },
    {
      pending: F.borrowing,
      caption: F.pooled,
      button: F.startOver,
      async enter(ctx) {
        light("pool");
        flow.active("app");
        panel.innerHTML = ledger([]);
        await flow.move(ctx, "app", "pool", "pool.query");
        flow.active("pool");
        await flow.move(ctx, "pool", "db", "SELECT …");
        flow.active("db");
        await flow.move(ctx, "db", "app", "DataRow", "ok");
        flow.active("app");
        panel.innerHTML = ledger(["query"], "query");
        panel.insertAdjacentHTML("beforeend", row(true, "repeat", F.borrowed) + row(true, "zap", F.noSetup));
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      flow.node("pool").toggleAttribute("data-dim", i > 0 && i < 5);
    },
  }).go(0);
}

/* ---------- 02 A burst against a pool ---------- */
{
  const sizeNow = byId("burst-size-now");
  const queueEl = byId("burst-queue");
  const slotsEl = byId("burst-slots");
  const doneEl = byId("burst-done");
  const out = byId("burst-out");
  const status = byId("burst-status");
  const note = byId("burst-note");
  const B = T.burst;
  const REQUESTS = 12;
  const QUERY_MS = 300;
  const TIMEOUT = 1000;
  // Real time runs twice as slow as the simulated clock, so each step is easy to follow.
  const SLOW = 2;
  let size = 3;
  let plan: Slot[] | null = null;
  let t0 = 0;
  let raf = 0;
  let sig = "";

  const chip = (r: Slot, s: string) => `<span class="cp-chip" data-s="${s}">#${r.id}</span>`;
  const endOf = (p: Slot[]) => Math.max(...p.map((r) => (r.timedOut ? TIMEOUT : r.end)));
  const dash = `<span class="cp-muted">${B.empty}</span>`;

  function render(t: number) {
    const states = plan ? plan.map((r) => stateAt(r, t, TIMEOUT)) : [];
    const key = `${size}|${states.join(",")}`;
    if (key === sig) return;
    sig = key;
    const by = (s: string) => (plan ?? []).filter((_, k) => states[k] === s);
    const waiting = by("waiting");
    const running = by("running");
    const finished = (plan ?? []).filter((_, k) => states[k] === "done" || states[k] === "failed");
    queueEl.innerHTML = waiting.length ? waiting.map((r) => chip(r, "waiting")).join("") : dash;
    slotsEl.style.setProperty("--n", String(size));
    slotsEl.innerHTML = Array.from({ length: size }, (_, k) => {
      const r = running.find((x) => x.slot === k);
      return `<div class="cp-slot"${r ? " data-busy" : ""}>${r ? chip(r, "running") : ""}</div>`;
    }).join("");
    doneEl.innerHTML = finished.length ? finished.map((r) => chip(r, r.timedOut ? "failed" : "done")).join("") : dash;
  }

  function idle() {
    cancelAnimationFrame(raf);
    plan = null;
    sig = "";
    sizeNow.textContent = String(size);
    render(0);
    out.innerHTML = `
      <div><span class="lab">${B.served}</span><span class="val cp-muted">-</span></div>
      <div><span class="lab">${B.timedOut}</span><span class="val cp-muted">-</span></div>`;
    status.className = "status";
    status.textContent = B.idle;
    note.toggleAttribute("data-off", true);
    lightCode("pool", "size");
  }

  function finish(p: Slot[]) {
    const served = p.filter((r) => !r.timedOut);
    const failed = p.length - served.length;
    const longest = Math.max(...served.map((r) => r.wait));
    out.innerHTML = `
      <div><span class="lab">${B.served}</span><span class="val">${served.length}</span></div>
      <div><span class="lab">${B.timedOut}</span><span class="val${failed ? " bad" : ""}">${failed}</span></div>
      <div><span class="lab">${B.longest}</span><span class="val">${B.ms(longest)}</span></div>
      <div><span class="lab">${B.doneAt}</span><span class="val">${B.ms(Math.max(...served.map((r) => r.end)))}</span></div>`;
    flash(out);
    status.className = `status ${failed ? "bad" : "ok"}`;
    status.innerHTML = failed ? `${svg("timer")}${B.someFailed(failed)}` : `${svg("check")}${B.allServed(longest)}`;
    note.querySelector("span")!.textContent = B.note;
    note.toggleAttribute("data-off", !failed);
    lightCode("pool", failed ? ["wait", "timeout"] : ["wait", "run"]);
  }

  function frame(now: number) {
    if (!plan) return;
    const end = endOf(plan);
    const t = Math.min((now - t0) / SLOW, end);
    render(t);
    status.className = "status";
    status.textContent = `${B.running} t = ${Math.round(t)} ms`;
    if (t < end) raf = requestAnimationFrame(frame);
    else finish(plan);
  }

  function send() {
    cancelAnimationFrame(raf);
    plan = schedule(size, REQUESTS, QUERY_MS, TIMEOUT);
    sig = "";
    note.toggleAttribute("data-off", true);
    lightCode("pool", ["wait", "run"]);
    if (reducedMotion()) {
      render(endOf(plan));
      finish(plan);
      return;
    }
    t0 = performance.now();
    raf = requestAnimationFrame(frame);
  }

  byId("burst-size").addEventListener("valuechange", (e) => {
    size = sliderValue(e);
    idle();
  });
  byId("burst-send").addEventListener("action", send);
  idle();
}

/* ---------- 03 Too many connections ---------- */
{
  const grid = byId("ex-grid");
  const out = byId("ex-out");
  const fatal = byId("ex-fatal");
  const status = byId("ex-status");
  const X = T.exhaust;
  let servers = 2;
  let poolSize = 10;
  let bouncer = false;

  function paint() {
    const c = connections(servers, poolSize, bouncer);
    byId("ex-servers-now").textContent = String(servers);
    byId("ex-pool-now").textContent = String(poolSize);
    grid.innerHTML = Array.from({ length: MAX_CONNECTIONS }, (_, i) => {
      if (i >= MAX_CONNECTIONS - RESERVED) return `<span class="cp-cell" data-c="reserved" title="${X.reserved}"></span>`;
      if (i >= c.open) return `<span class="cp-cell"></span>`;
      const owner = bouncer ? "bouncer" : String(Math.floor(i / poolSize) % 2);
      return `<span class="cp-cell" data-c="${owner}"></span>`;
    }).join("");
    out.innerHTML = `
      ${bouncer ? `<div><span class="lab">${X.clients}</span><span class="val">${c.clients}</span></div>` : ""}
      <div><span class="lab">${X.asked}</span><span class="val">${c.wanted}</span></div>
      <div><span class="lab">${X.open}</span><span class="val">${c.open} / ${MAX_CONNECTIONS - RESERVED}</span></div>
      <div><span class="lab">${X.refused}</span><span class="val${c.refused ? " bad" : ""}">${c.refused}</span></div>`;
    // Past 97 the reserved slots answer first, past 100 the server is simply full.
    fatal.textContent = !c.refused
      ? ""
      : c.wanted > MAX_CONNECTIONS
        ? "FATAL:  sorry, too many clients already"
        : "FATAL:  remaining connection slots are reserved for roles with the SUPERUSER attribute";
    fatal.toggleAttribute("data-off", !c.refused);
    if (c.refused) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${X.over(c.refused)}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${bouncer ? X.bouncerOk(c.clients, c.open) : X.fits(c.open)}`;
    }
    lightCode("pgconf", bouncer ? "bouncer" : "direct");
    lightCode("bouncer", bouncer ? "bouncer" : null);
  }

  byId("ex-servers").addEventListener("valuechange", (e) => {
    servers = sliderValue(e);
    paint();
  });
  byId("ex-pool").addEventListener("valuechange", (e) => {
    poolSize = sliderValue(e);
    paint();
  });
  byId("ex-mode").addEventListener("valuechange", (e) => {
    bouncer = (e as CustomEvent<{ value: string | null }>).detail.value === "bouncer";
    paint();
  });
  paint();
}
