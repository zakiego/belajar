import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import {
  MAX_RECEIVES,
  PER_WORKER,
  SECONDS,
  SPIKE_FROM,
  SPIKE_TO,
  VISIBILITY,
  ack,
  backlog,
  bodyOf,
  crash,
  isVisible,
  newQueue,
  publish,
  receive,
  wait,
  type Msg,
} from "./queue";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;

/* ---------- 01 Publish, receive, ack ---------- */
{
  const root = byId("flow-queue");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const light = (tag: string | null) => {
    lightCode("checkout", tag);
    lightCode("consume", tag);
  };
  const dimWorker = (on: boolean) => flow.node("worker").toggleAttribute("data-dim", on);

  // The queue's one message: null when empty, else its state and how often it was received.
  const queueView = (state: "visible" | "hidden" | null, receives = 0, extra = "") => {
    const body = state
      ? `<div><span class="lab">#1</span><span class="val">${esc(bodyOf({ id: 1, poison: false, receives, visibleAt: 0 }))}</span></div>
         <div><span class="lab">${F.stateLab}</span><span class="val ${state === "visible" ? "mq-ok" : "mq-warn"}">${state === "visible" ? F.visible : F.hidden(VISIBILITY)}</span></div>
         <div><span class="lab">${F.countLab}</span><span class="val">${F.receives(receives)}</span></div>`
      : `<div><span class="lab">receipts</span><span class="val mq-muted">${F.empty}</span></div>`;
    return `${label(T.page.queueLabel, extra)}<div class="compare" style="margin-top:0">${body}</div>`;
  };

  const steps: Step[] = [
    {
      caption: F.customerPays,
      button: F.placeOrder,
      enter() {
        light(null);
        dimWorker(false);
        flow.active("shop");
        panel.innerHTML = queueView(null);
      },
    },
    {
      pending: F.publishing,
      caption: F.published,
      button: F.workerReceives,
      async enter(ctx) {
        light("publish");
        dimWorker(false);
        flow.active("shop");
        panel.innerHTML = queueView(null);
        await flow.move(ctx, "shop", "queue", "order.created #1", "token");
        flow.active("queue");
        panel.innerHTML = queueView("visible", 0);
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.answered));
      },
    },
    {
      pending: F.receiving,
      caption: F.takes,
      button: F.workerCrashes,
      async enter(ctx) {
        light("receive");
        dimWorker(false);
        flow.active("queue");
        panel.innerHTML = queueView("visible", 0);
        await flow.move(ctx, "queue", "worker", "#1");
        flow.active("worker");
        panel.innerHTML = queueView("hidden", 1);
        panel.insertAdjacentHTML("beforeend", row(true, "inbox", F.stillStored));
      },
    },
    {
      pending: F.working,
      caption: F.died,
      button: F.wait30,
      async enter(ctx) {
        light("crash");
        dimWorker(false);
        flow.active("worker");
        panel.innerHTML = queueView("hidden", 1);
        await ctx.wait(1200);
        dimWorker(true);
        flow.active(null);
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.noAck));
      },
    },
    {
      pending: F.waiting,
      caption: F.redelivered,
      button: F.sendAck,
      async enter(ctx) {
        light("redeliver");
        dimWorker(true);
        flow.active("queue");
        const p = pipe([{ k: F.stateLab, v: F.hidden(VISIBILITY) }, { op: `${VISIBILITY} s`, icon: "timer", dur: 1400, color: "var(--amber)" }, { k: F.stateLab, v: F.visible, cls: "mq-ok" }]);
        panel.innerHTML = `${label(T.page.queueLabel)}${p.html}`;
        await ctx.wait(p.end + 200);
        panel.insertAdjacentHTML("beforeend", row(true, "clock", F.backInView));
        dimWorker(false);
        await flow.move(ctx, "queue", "worker", F.again);
        flow.active("worker");
        panel.innerHTML = queueView("hidden", 2);
      },
    },
    {
      pending: F.acking,
      caption: F.acked,
      button: F.startOver,
      async enter(ctx) {
        light("ack");
        dimWorker(false);
        flow.active("worker");
        panel.innerHTML = queueView("hidden", 2);
        await ctx.wait(700);
        await flow.move(ctx, "worker", "queue", "ack #1", "ok");
        flow.active("queue");
        panel.innerHTML = queueView(null);
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.deleted) + row(false, "warning", F.twice));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Run the worker yourself ---------- */
{
  const B = T.box;
  const q = newQueue();
  const listEl = byId("mq-list");
  const dlqEl = byId("mq-dlq");
  const workerEl = byId("mq-worker");
  const doneEl = byId("mq-done");
  const clockEl = byId("mq-clock");
  const status = byId("mq-status");
  const btn = {
    pub: byId("mq-pub"),
    bad: byId("mq-bad"),
    recv: byId("mq-recv"),
    ack: byId("mq-ack"),
    crash: byId("mq-crash"),
    wait: byId("mq-wait"),
  };
  // What the worker last did with a broken message, so its panel can say so
  let threwOn: number | null = null;
  let fresh: number | null = null;

  const msgRow = (m: Msg, dead = false) => {
    const state = dead
      ? `<span class="mq-bad">${B.failed(m.receives)}</span>`
      : isVisible(q, m)
        ? `<span class="mq-ok">${B.visible}</span>`
        : `<span class="mq-warn">${B.hidden(m.visibleAt - q.now)}</span>`;
    return `<div class="mq-row${m.id === fresh ? " reveal" : ""}${q.holding === m ? " held" : ""}">
      <span class="mq-id">#${m.id}</span>
      <span class="mq-body${m.poison ? " mq-bad" : ""}">${esc(bodyOf(m))}</span>
      <span class="mq-state">${state}</span>
      <span class="mq-count" title="receives">${B.receivesOf(m.receives, MAX_RECEIVES)}</span>
    </div>`;
  };

  function paint() {
    clockEl.textContent = `t = ${q.now} s`;
    listEl.innerHTML = q.msgs.length ? q.msgs.map((m) => msgRow(m)).join("") : `<p class="mq-empty">${B.nothing}</p>`;
    dlqEl.innerHTML = q.dlq.length ? q.dlq.map((m) => msgRow(m, true)).join("") : `<p class="mq-empty">${B.dlqEmpty}</p>`;
    workerEl.className = `mq-worker${q.holding ? " busy" : threwOn !== null ? " bad" : ""}`;
    workerEl.textContent = q.holding ? B.holding(q.holding.id) : threwOn !== null ? B.threw(threwOn) : B.idle;
    doneEl.textContent = B.done(q.done);
    btn.recv.toggleAttribute("disabled", q.holding !== null);
    btn.ack.toggleAttribute("disabled", q.holding === null);
    btn.crash.toggleAttribute("disabled", q.holding === null);
    fresh = null;
  }
  const say = (ok: boolean, icon: IconName, text: string, tags: string[]) => {
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(icon)}${esc(text)}`;
    lightCode("worker", tags);
    lightCode("config", tags);
  };

  const publishOne = (poison: boolean) => {
    const m = publish(q, poison);
    fresh = m.id;
    threwOn = null;
    paint();
    say(true, "inbox", B.published(m.id), []);
  };
  btn.pub.addEventListener("action", () => publishOne(false));
  btn.bad.addEventListener("action", () => publishOne(true));

  btn.recv.addEventListener("action", () => {
    const r = receive(q);
    threwOn = r.kind === "threw" ? r.msg.id : null;
    if (r.dead.length) fresh = r.dead[r.dead.length - 1].id;
    paint();
    if (r.kind === "got") say(true, "check", B.got(r.msg.id), ["receive"]);
    else if (r.kind === "threw") say(false, "x", B.threwStatus(r.msg.id, r.msg.receives, MAX_RECEIVES), ["threw"]);
    else if (r.dead.length) say(false, "warning", B.dead(r.dead[0].id, MAX_RECEIVES), ["dead"]);
    else say(false, "x", B.nothingVisible, ["empty"]);
    if (r.dead.length) flash(dlqEl);
  });
  btn.ack.addEventListener("action", () => {
    const m = ack(q);
    if (!m) return;
    paint();
    say(true, "check", B.ackedStatus(m.id), ["ack"]);
  });
  btn.crash.addEventListener("action", () => {
    const m = crash(q);
    if (!m) return;
    paint();
    say(false, "warning", B.crashed(m.id), ["crash"]);
  });
  btn.wait.addEventListener("action", () => {
    const back = wait(q, VISIBILITY);
    threwOn = null;
    paint();
    flash(clockEl);
    say(true, "clock", B.later(back), ["wait"]);
  });

  paint();
  status.className = "status";
  status.textContent = B.start;
}

/* ---------- 03 A spike hits the queue ---------- */
{
  const B = T.backlog;
  const chart = byId("bl-chart");
  const band = byId("bl-band");
  const rateVal = byId("bl-rate-val");
  const workersVal = byId("bl-workers-val");
  const stats = byId("bl-stats");
  const status = byId("bl-status");
  const state = { rate: 6, workers: 3, spike: false };
  let last = "";

  chart.insertAdjacentHTML("beforeend", Array.from({ length: SECONDS }, () => `<span class="mq-bar"><i></i></span>`).join(""));
  const bars = [...chart.querySelectorAll<HTMLElement>(".mq-bar i")];
  band.style.left = `${(SPIKE_FROM / SECONDS) * 100}%`;
  band.style.width = `${((SPIKE_TO - SPIKE_FROM) / SECONDS) * 100}%`;

  function paint() {
    const cap = state.workers * PER_WORKER;
    const b = backlog(state.rate, state.workers, state.spike);
    rateVal.textContent = B.perSec(state.rate);
    workersVal.textContent = B.workers(state.workers, cap);
    band.classList.toggle("on", state.spike);

    // Scale bars to the tallest one, but never so small that a few messages fill the chart
    const top = Math.max(b.peak, 40);
    bars.forEach((el, t) => {
      const d = b.depth[t];
      el.style.transform = `scaleY(${d / top})`;
      el.parentElement!.classList.toggle("hot", d > cap * 2);
    });

    const drained = !state.spike || b.peak === 0 ? "-" : b.drainedAt !== null ? B.at(b.drainedAt) : B.never;
    stats.innerHTML = `
      <div><span class="lab">${B.peak}</span><span class="val">${b.peak ? B.msgs(b.peak) : B.noBacklog}</span></div>
      <div><span class="lab">${B.longest}</span><span class="val${b.longestWait > 10 ? " bad" : ""}">${B.secs(b.longestWait)}</span></div>
      <div><span class="lab">${B.drained}</span><span class="val">${drained}</span></div>`;

    const kind = !b.keepsUp ? "behind" : b.peak === 0 ? "workers" : "spike";
    const draining = kind === "spike" && b.drainedAt === null;
    status.className = `status ${kind === "behind" ? "bad" : "ok"}`;
    status.innerHTML =
      kind === "behind"
        ? `${svg("warning")}${B.behind}`
        : kind === "spike"
          ? `${svg("inbox")}${draining ? B.stillDraining : B.absorbs}`
          : `${svg("check")}${B.keepsUp}`;
    if (kind !== last) {
      lightCode("scale", kind);
      last = kind;
    }
  }

  byId("bl-rate").addEventListener("valuechange", (e) => {
    state.rate = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  byId("bl-workers").addEventListener("valuechange", (e) => {
    state.workers = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  byId("bl-spike").addEventListener("valuechange", (e) => {
    state.spike = (e as CustomEvent<{ value: string | null }>).detail.value === "on";
    paint();
  });
  paint();
}
