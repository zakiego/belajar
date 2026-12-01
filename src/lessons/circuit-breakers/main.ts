import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { COOLDOWN_S, POOL, call, cooldownLeft, newBreaker, outage, wait, type Call, type State } from "./breaker";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;
const stateCls: Record<State, string> = { closed: "cb-ok", open: "cb-bad", "half-open": "cb-warn" };

/* ---------- 01 Closed, open, half-open ---------- */
{
  const root = byId("flow-breaker");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const MAX = 3;
  const light = (tag: string | string[] | null, page: string | null = null) => {
    lightCode("breaker", tag);
    lightCode("page", page);
  };
  const dimService = (on: boolean) => flow.node("service").toggleAttribute("data-dim", on);

  const meta = (state: State, failures: number, cooldown: string | null = null) =>
    `${label(T.page.breaker)}<div class="compare" style="margin-top:0">
      <div><span class="lab">${F.stateLab}</span><span class="val ${stateCls[state]}" data-state>${T.states[state]}</span></div>
      <div><span class="lab">${F.failures}</span><span class="val" data-failures>${F.inRow(failures, MAX)}</span></div>
      ${cooldown ? `<div><span class="lab">${F.cooldown}</span><span class="val">${cooldown}</span></div>` : ""}
    </div>`;

  const steps: Step[] = [
    {
      caption: F.sitsBetween,
      button: F.sendCall,
      enter() {
        light(null);
        dimService(false);
        flow.active("app");
        panel.innerHTML = meta("closed", 0);
      },
    },
    {
      pending: F.calling,
      caption: F.passes,
      button: F.goesDown,
      async enter(ctx) {
        light("pass", "pass");
        dimService(false);
        flow.active("app");
        panel.innerHTML = meta("closed", 0);
        await flow.move(ctx, "app", "service", "GET /recs");
        flow.active("service");
        await flow.move(ctx, "service", "app", "200 · 80 ms", "ok");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(true, "check", "200 OK · 80 ms"));
      },
    },
    {
      pending: F.failing,
      caption: F.trips,
      button: F.callAgain,
      async enter(ctx) {
        light("fail", "fail");
        dimService(true);
        flow.active("app");
        panel.innerHTML = meta("closed", 0);
        await flow.move(ctx, "app", "service", "GET /recs ×3");
        await ctx.wait(400);
        await flow.move(ctx, "service", "app", "timeout ×3", "bad");
        flow.active("breaker");
        const count = panel.querySelector("[data-failures]")!;
        for (let n = 1; n <= MAX; n++) {
          count.textContent = F.inRow(n, MAX);
          flash(count);
          await ctx.wait(450);
        }
        light("trip", "fail");
        const st = panel.querySelector("[data-state]")!;
        st.className = `val ${stateCls.open}`;
        st.textContent = T.states.open;
        panel.insertAdjacentHTML("beforeend", row(false, "timer", F.waitedEach));
      },
    },
    {
      pending: F.rejecting,
      caption: F.fastFail,
      button: F.wait20,
      async enter(ctx) {
        light("fast", "fast");
        dimService(true);
        flow.active("app");
        panel.innerHTML = meta("open", MAX, `${COOLDOWN_S} s`);
        await flow.move(ctx, "app", "breaker", "GET /recs");
        flow.active("breaker");
        await flow.move(ctx, "breaker", "app", "OpenError · 0 ms", "bad");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(true, "zap", F.noWait) + row(true, "list-checks", F.fallback));
      },
    },
    {
      pending: F.trying,
      caption: F.trial,
      button: F.startOver,
      async enter(ctx) {
        light("cooldown");
        dimService(false);
        flow.active("breaker");
        const p = pipe([{ k: F.stateLab, v: T.states.open, cls: "cb-bad" }, { op: `${COOLDOWN_S} s`, icon: "timer", dur: 1400, color: "var(--amber)" }, { k: F.stateLab, v: T.states["half-open"], cls: "cb-warn" }]);
        panel.innerHTML = `${label(T.page.breaker)}${p.html}`;
        await ctx.wait(p.end + 200);
        light("trial", "pass");
        await flow.move(ctx, "app", "service", "GET /recs");
        flow.active("service");
        await flow.move(ctx, "service", "app", "200 · 80 ms", "ok");
        flow.active("app");
        panel.innerHTML = meta("closed", 0);
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.closedAgain));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Drive the breaker ---------- */
{
  const P = T.play;
  const b = newBreaker(3);
  const states = byId("cb-states");
  const metaEl = byId("cb-meta");
  const thVal = byId("cb-th-val");
  const clock = byId("cb-clock");
  const log = byId("cb-log");
  const status = byId("cb-status");
  const LOG_MAX = 8;
  let healthy = true;
  let n = 0;

  const secs = (s: number) => formatNumber(Math.round(s * 10) / 10);
  function paint() {
    states.querySelectorAll<HTMLElement>(".cb-state").forEach((el) => el.toggleAttribute("data-on", el.dataset.state === b.state));
    thVal.textContent = String(b.threshold);
    clock.textContent = P.clock(secs(b.now));
    const cd = b.state === "open" ? P.cooldownLeft(Math.ceil(cooldownLeft(b))) : b.state === "half-open" ? P.trialNext : "-";
    metaEl.innerHTML = `
      <div><span class="lab">${T.flow.failures}</span><span class="val">${T.flow.inRow(b.failures, b.threshold)} <span class="cb-muted">· ${P.resetsOnSuccess}</span></span></div>
      <div><span class="lab">${T.flow.cooldown}</span><span class="val">${cd}</span></div>`;
  }
  const say = (ok: boolean, icon: IconName, text: string) => {
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(icon)}${esc(text)}`;
  };

  const lineFor = (c: Call) =>
    c.result === "ok" ? P.ok(c.ms) : c.result === "fail" ? P.fail : c.result === "fast" ? P.fast : c.result === "trial-ok" ? P.trialOk(c.ms) : P.trialFail;
  const tagsFor = (c: Call) =>
    c.result === "ok" ? "pass" : c.result === "fail" ? (c.tripped ? ["fail", "trip"] : "fail") : c.result === "fast" ? "fast" : c.result === "trial-ok" ? "trial" : ["trial", "fail", "trip"];

  function one() {
    const c = call(b, healthy);
    n += 1;
    const good = c.result === "ok" || c.result === "trial-ok";
    log.insertAdjacentHTML(
      "afterbegin",
      `<li class="reveal"><span class="cb-n">#${n}</span><span class="cb-st ${stateCls[c.state]}">${T.states[c.state]}</span><span class="${good ? "cb-ok" : c.result === "fast" ? "cb-muted" : "cb-bad"}">${lineFor(c)}</span></li>`,
    );
    while (log.children.length > LOG_MAX) log.lastElementChild!.remove();
    return c;
  }
  function report(c: Call) {
    paint();
    if (c.result === "ok") say(true, "check", P.sayOk);
    else if (c.result === "fail") say(false, c.tripped ? "warning" : "x", c.tripped ? P.sayTrip : P.sayFail(b.failures, b.threshold));
    else if (c.result === "fast") say(true, "zap", P.sayFast(Math.ceil(cooldownLeft(b))));
    else if (c.result === "trial-ok") say(true, "check", P.sayTrialOk);
    else say(false, "warning", P.sayTrialFail);
    lightCode("play", tagsFor(c));
  }

  byId("cb-call").addEventListener("action", () => report(one()));
  byId("cb-five").addEventListener("action", () => {
    let last = one();
    for (let k = 1; k < 5; k++) last = one();
    report(last);
  });
  byId("cb-wait").addEventListener("action", () => {
    const was = b.state;
    const half = wait(b, 10);
    paint();
    flash(clock);
    if (half) say(true, "clock", P.sayHalf);
    else if (was === "open") say(true, "clock", P.sayWait(Math.ceil(cooldownLeft(b))));
    else say(true, "clock", P.sayWaitClosed);
    lightCode("play", half ? "cooldown" : null);
  });
  byId("cb-health").addEventListener("valuechange", (e) => {
    healthy = (e as CustomEvent<{ value: string | null }>).detail.value !== "down";
  });
  byId("cb-th").addEventListener("valuechange", (e) => {
    b.threshold = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
  status.className = "status";
  status.textContent = P.start;
}

/* ---------- 03 Why fail fast ---------- */
{
  const O = T.outage;
  const rpsVal = byId("ou-rps-val");
  const busyEl = byId("ou-busy");
  const pool = byId("ou-pool");
  const stats = byId("ou-stats");
  const status = byId("ou-status");
  let rps = 20;
  let timeout = 2;
  let on = false;
  let last = "";

  pool.innerHTML = Array.from({ length: POOL }, () => `<span class="cb-cell"></span>`).join("");
  const cells = [...pool.children] as HTMLElement[];
  const num = (x: number) => (x < 1 ? "<1" : formatNumber(Math.round(x)));
  const time = (s: number) => (s < 0.01 ? "1 ms" : `${formatNumber(Math.round(s * 10) / 10)} s`);

  function paint() {
    const o = outage(rps, timeout, on);
    rpsVal.textContent = `${rps} / s`;
    const filled = Math.min(POOL, Math.ceil(o.busy));
    cells.forEach((c, k) => {
      c.className = `cb-cell${k < filled ? (o.exhausted ? " full" : " busy") : ""}`;
    });
    busyEl.textContent = o.exhausted ? `${formatNumber(Math.round(o.busy))} / ${POOL}` : `${num(o.busy)} / ${POOL}`;
    stats.innerHTML = `
      <div><span class="lab">${O.pool}</span><span class="val${o.exhausted ? " bad" : ""}">${O.workers(num(o.busy))}</span></div>
      <div><span class="lab">${O.pageWait}</span><span class="val${on ? " cb-ok" : ""}">${time(o.pageWait)}</span></div>
      <div><span class="lab">${O.trips}</span><span class="val">${o.trippedAfter === null ? "-" : time(o.trippedAfter)}</span></div>`;
    const kind = o.exhausted ? "exhausted" : on ? "open" : "strained";
    status.className = `status ${kind === "open" ? "ok" : "bad"}`;
    status.innerHTML = `${svg(kind === "open" ? "check" : "warning")}${O[kind]}`;
    const tag = on ? "on" : "off";
    if (tag !== last) {
      lightCode("outage", tag);
      last = tag;
    }
  }

  byId("ou-rps").addEventListener("valuechange", (e) => {
    rps = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  byId("ou-timeout").addEventListener("valuechange", (e) => {
    timeout = Number((e as CustomEvent<{ value: string | null }>).detail.value ?? timeout);
    paint();
  });
  byId("ou-breaker").addEventListener("valuechange", (e) => {
    on = (e as CustomEvent<{ value: string | null }>).detail.value === "on";
    paint();
  });
  paint();
}
