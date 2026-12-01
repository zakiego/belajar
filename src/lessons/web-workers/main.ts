import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { label } from "../../kit/util";
import { copy } from "./copy";
import { MB, countPrimes, type FromWorker, type ToWorker } from "./primes";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const fmtMs = (ms: number) => formatNumber(ms < 10 ? Math.round(ms * 10) / 10 : Math.round(ms));
// A real worker thread, built by Vite from worker.ts. Each sandbox gets its own.
const spawn = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

// Post one message and wait for the reply with the same id.
function reply(w: Worker, id: number) {
  return new Promise<FromWorker>((resolve) => {
    const on = (e: MessageEvent<FromWorker>) => {
      if (e.data.id !== id) return;
      w.removeEventListener("message", on);
      resolve(e.data);
    };
    w.addEventListener("message", on);
  });
}

/* ---------- 01 Hand the work to a second thread ---------- */
{
  const root = byId("flow-worker");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const N = 5_000_000;
  const COUNT = 348_513; // countPrimes(5_000_000)
  const BUF = 64 * MB;
  const light = (tag: string | string[] | null) => {
    lightCode("ww-page", tag);
    lightCode("ww-worker", tag);
  };

  // A lane of 12 frames. f: painted, w: counting, m: a message, ".": idle. Cells from `from` on rise in.
  const CLS: Record<string, string> = { f: "f", w: "w", m: "m", ".": "" };
  const lane = (name: string, cells: string, from = 0) =>
    `<div class="ww-lane"><span class="lab">${name}</span><span class="ww-cells">${[...cells]
      .map((c, k) => `<i class="ww-cell ${CLS[c]}${k >= from ? " reveal" : ""}" style="--d:${Math.max(0, k - from) * 70}ms"></i>`)
      .join("")}</span></div>`;
  const legend = `<div class="ww-legend"><span><i class="ww-cell f"></i>${F.painted}</span><span><i class="ww-cell w"></i>${F.work}</span><span><i class="ww-cell m"></i>${F.message}</span></div>`;
  const lanes = (rows: string) => `${label(F.lanes)}<div class="compare ww-lanes">${rows}</div>${legend}`;
  const row = (ok: boolean, icon: IconName, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;
  const pairs = (items: [string, string][]) =>
    `<div class="compare" style="margin-top:0">${items.map(([k, v]) => `<div><span class="lab">${k}</span><span class="val">${v}</span></div>`).join("")}</div>`;
  const LANE_MS = 12 * 70 + 600;

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.runMain,
      enter() {
        light(null);
        flow.active("main");
        panel.innerHTML = `${pairs([[F.target, formatNumber(N)]])}<div style="margin-top:20px">${lanes(lane(T.page.mainThread, "............", 12))}</div>`;
      },
    },
    {
      pending: F.countingMain,
      caption: F.blocked,
      button: F.startWorker,
      async enter(ctx) {
        light("main");
        flow.active("main");
        panel.innerHTML = lanes(lane(T.page.mainThread, "ffwwwwwwwwff"));
        await ctx.wait(LANE_MS);
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.frozen));
      },
    },
    {
      caption: F.created,
      button: F.sendNumber,
      async enter(ctx) {
        light("create");
        flow.active(["main", "worker"]);
        panel.innerHTML = label(T.page.worker);
        const items: [boolean, IconName, string][] = [
          [true, "repeat", F.hasLoop],
          [true, "check", F.hasApis],
          [false, "x", F.noDom],
        ];
        for (const [ok, icon, text] of items) {
          panel.insertAdjacentHTML("beforeend", row(ok, icon, text));
          await ctx.wait(300);
        }
      },
    },
    {
      pending: F.posting,
      caption: F.posted,
      button: F.letCount,
      async enter(ctx) {
        light("post");
        flow.active("main");
        panel.innerHTML = pairs([
          [F.sent, formatNumber(N)],
          [F.how, F.cloneHow],
          [F.mainIs, F.freeAgain],
        ]);
        await flow.move(ctx, "main", "worker", `postMessage(${N})`, "token");
        flow.active("worker");
      },
    },
    {
      pending: F.countingWorker,
      caption: F.bothRun,
      button: F.sendBack,
      async enter(ctx) {
        light("work");
        flow.active(["main", "worker"]);
        panel.innerHTML = lanes(lane(T.page.mainThread, "fmffffffffff") + lane(T.page.worker, ".wwwwwwwwww."));
        await ctx.wait(LANE_MS);
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.stillPaints));
      },
    },
    {
      pending: F.postingBack,
      caption: F.answered,
      button: F.sendBuffer,
      async enter(ctx) {
        light(["reply", "onmessage"]);
        flow.active("worker");
        panel.innerHTML = lanes(lane(T.page.mainThread, "fmffffffffmf", 10) + lane(T.page.worker, ".wwwwwwwwwm.", 10));
        await flow.move(ctx, "worker", "main", `postMessage(${COUNT})`, "ok");
        flow.active("main");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${pairs([[F.result, formatNumber(COUNT)]])}</div>`);
        panel.insertAdjacentHTML("beforeend", row(true, "app-window", F.rendered));
      },
    },
    {
      pending: F.transferring,
      caption: F.transferred,
      button: F.startOver,
      async enter(ctx) {
        light("transfer");
        flow.active("main");
        panel.innerHTML = pairs([[`buf ${F.before}`, `${formatNumber(BUF)} B`]]);
        await flow.move(ctx, "main", "worker", "ArrayBuffer 64 MB", "token");
        flow.active("worker");
        panel.innerHTML = pairs([
          [`buf ${F.before}`, `${formatNumber(BUF)} B`],
          [`buf ${F.after}`, `<span class="ww-zero">0 B</span>`],
        ]);
        panel.insertAdjacentHTML("beforeend", row(true, "zap", F.noCopy));
        await ctx.wait(300);
        panel.insertAdjacentHTML("beforeend", row(false, "warning", F.detached));
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      // there is no worker until step 3 creates it
      flow.node("worker").toggleAttribute("data-dim", i < 2);
    },
  }).go(0);
}

/* ---------- 02 Count primes for real ---------- */
{
  const slider = byId("run-n");
  const nNow = byId("run-n-now");
  const modeEl = byId("run-mode");
  const track = byId("run-dot").parentElement!;
  const dot = byId("run-dot");
  const framesEl = byId("run-frames");
  const gapEl = byId("run-gap");
  const msEl = byId("run-ms");
  const countEl = byId("run-count");
  const status = byId("run-status");
  const go = byId("run-go");
  const LEAD_MS = 400;
  const SPEED = 1 / 1200; // one sweep across the track every 1.2 s
  let n = 5_000_000;
  let mode: "main" | "worker" = "main";
  let worker: Worker | null = null;
  let seq = 0;
  let running = false;

  const showN = () => (nNow.textContent = formatNumber(n));
  const lightRun = () => lightCode("ww-run", mode === "main" ? "main" : ["worker", "reply"]);
  function place(phase: number) {
    // a triangle wave, so the dot sweeps right then left
    const p = 1 - Math.abs((phase % 2) - 1);
    const room = track.clientWidth - dot.offsetWidth - 12;
    dot.style.transform = `translateX(${Math.max(0, room * p)}px)`;
  }

  async function start() {
    if (running) return;
    running = true;
    go.toggleAttribute("disabled", true);
    status.className = "status";
    status.textContent = T.run.working;
    framesEl.textContent = "0";
    gapEl.textContent = "0 ms";
    msEl.textContent = "0 ms";
    countEl.textContent = "-";
    lightRun();
    lightCode("ww-primes", "count");

    // The dot moves from requestAnimationFrame, on the main thread, so it stops when that thread stops.
    let last = 0;
    let phase = 0;
    let gap = 0;
    let frames = 0;
    let workStart = Infinity;
    let workEnd = Infinity;
    let raf = 0;
    const tick = (now: number) => {
      if (last) {
        const dt = now - last;
        phase += dt * SPEED;
        if (now > workStart) gap = Math.max(gap, dt);
      }
      last = now;
      if (now >= workStart && now <= workEnd) frames++;
      place(phase);
      framesEl.textContent = formatNumber(frames);
      gapEl.textContent = `${fmtMs(gap)} ms`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    await sleep(LEAD_MS);

    let count: number;
    workStart = performance.now();
    if (mode === "main") {
      count = countPrimes(n);
    } else {
      worker ??= spawn();
      const id = ++seq;
      const back = reply(worker, id);
      worker.postMessage({ id, kind: "primes", n } satisfies ToWorker);
      const res = await back;
      count = res.kind === "primes" ? res.count : 0;
    }
    workEnd = performance.now();
    msEl.textContent = `${fmtMs(workEnd - workStart)} ms`;
    countEl.textContent = formatNumber(count);
    // keep drawing a little longer, so the frame right after a freeze gets measured
    await sleep(LEAD_MS);
    cancelAnimationFrame(raf);

    const smooth = mode === "worker";
    status.className = `status ${smooth ? "ok" : "bad"}`;
    status.innerHTML = smooth ? `${svg("check")}${T.run.smooth(formatNumber(frames))}` : `${svg("x")}${T.run.froze(fmtMs(gap))}`;
    running = false;
    go.toggleAttribute("disabled", false);
  }

  slider.addEventListener("valuechange", (e) => {
    n = Number((e as CustomEvent<{ value: number }>).detail.value) * 1_000_000;
    showN();
  });
  modeEl.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (v !== "main" && v !== "worker") return;
    mode = v;
    if (!running) lightRun();
  });
  go.addEventListener("action", start);
  showN();
  place(0);
  status.className = "status";
  status.textContent = T.run.idle;
}

/* ---------- 03 Copy or transfer ---------- */
{
  const slider = byId("tx-mb");
  const mbNow = byId("tx-mb-now");
  const modeEl = byId("tx-mode");
  const postEl = byId("tx-post");
  const afterEl = byId("tx-after");
  const tripEl = byId("tx-trip");
  const backEl = byId("tx-back");
  const status = byId("tx-status");
  const go = byId("tx-go");
  let mb = 32;
  let move = false;
  let worker: Worker | null = null;
  let seq = 0;
  let running = false;

  function idle() {
    for (const el of [postEl, afterEl, tripEl, backEl]) {
      el.textContent = "-";
      el.className = "val";
    }
    status.className = "status";
    status.textContent = T.transfer.idle;
    lightCode("ww-transfer", move ? "transfer" : "copy");
    lightCode("ww-echo", null);
  }

  async function send() {
    if (running) return;
    let buf: ArrayBuffer;
    try {
      buf = new ArrayBuffer(mb * MB);
    } catch {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${T.transfer.failed}`;
      return;
    }
    running = true;
    go.toggleAttribute("disabled", true);
    status.className = "status";
    status.textContent = T.transfer.sending;
    worker ??= spawn();
    const id = ++seq;
    const back = reply(worker, id);
    const msg: ToWorker = { id, kind: "echo", buf, transfer: move };

    const t0 = performance.now();
    worker.postMessage(msg, move ? [buf] : []);
    const post = performance.now() - t0;
    // read right after postMessage: a transferred buffer is already detached here
    const after = buf.byteLength;
    postEl.textContent = `${fmtMs(post)} ms`;
    afterEl.textContent = `${formatNumber(after)} B`;
    afterEl.className = `val ${after === 0 ? "ww-zero" : ""}`;

    const res = await back;
    const trip = performance.now() - t0;
    const got = res.kind === "echo" ? res.buf.byteLength : 0;
    tripEl.textContent = `${fmtMs(trip)} ms`;
    backEl.textContent = `${formatNumber(got / MB)} MB`;
    lightCode("ww-echo", move ? "transfer" : "copy");
    status.className = `status ${move ? "ok" : ""}`;
    status.innerHTML = move ? `${svg("zap")}${T.transfer.moved(fmtMs(post))}` : `${svg("copy")}${T.transfer.copied(fmtMs(post))}`;
    running = false;
    go.toggleAttribute("disabled", false);
  }

  slider.addEventListener("valuechange", (e) => {
    mb = Number((e as CustomEvent<{ value: number }>).detail.value);
    mbNow.textContent = `${mb} MB`;
    if (!running) idle();
  });
  modeEl.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (v !== "copy" && v !== "transfer") return;
    move = v === "transfer";
    if (!running) idle();
  });
  go.addEventListener("action", send);
  idle();
}
