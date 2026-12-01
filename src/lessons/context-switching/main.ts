import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pageLocale, pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { flash, label } from "../../kit/util";
import { copy } from "./copy";
import { LOST_LIMIT, WAIT_LIMIT, roundOf } from "./round";

const T = pick(copy);
const F = T.flow;

const byId = (id: string) => document.getElementById(id)!;
const loc = pageLocale() === "id" ? "id-ID" : "en-US";
const num = (n: number, digits = 1) => n.toLocaleString(loc, { maximumFractionDigits: digits });
const row = (ok: boolean, icon: IconName, text: string, d = 0) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms">${svg(icon)}<span>${text}</span></div>`;
const reg = (k: string, v: string, why: string, d = 0) =>
  `<div class="cx-reg reveal" style="--d:${d}ms"><span class="k">${k}</span><span class="v">${v}</span><span class="why">${why}</span></div>`;

/* ---------- 01 Three tasks, one core ---------- */
{
  const root = byId("flow-switch");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const queueEl = byId("cx-queue");
  const light = (tag: string | string[] | null) => {
    lightCode("tasks", tag);
    lightCode("sched", tag);
  };

  type State = keyof typeof F.states;
  type Who = "editor" | "compiler" | "music";
  type Scene = { editor: State; compiler: State; music: State; vol: number; invol: number };
  const START: Scene = { editor: "running", compiler: "ready", music: "ready", vol: 0, invol: 0 };

  // Paints the run queue strip. vol counts the editor's voluntary switches, invol the compiler's forced ones.
  function scene(s: Scene) {
    (["editor", "compiler", "music"] as Who[]).forEach((who) => {
      const el = queueEl.querySelector<HTMLElement>(`[data-task="${who}"]`)!;
      const stateEl = el.querySelector<HTMLElement>("[data-state]")!;
      if (el.dataset.now !== s[who]) {
        el.dataset.now = s[who];
        stateEl.textContent = F.states[s[who]];
        flash(el);
      }
      el.querySelector("[data-vol]")!.textContent = String(who === "editor" ? s.vol : 0);
      el.querySelector("[data-invol]")!.textContent = String(who === "compiler" ? s.invol : 0);
    });
  }

  const EDITOR_REGS = { rip: "0x55d4c3a1f2b0", rsp: "0x7ffc8e21d9a0", rax: "0", ksp: "0xffffc90000a3fe58" };
  const COMPILER_REGS = { rip: "0x5610a2e48c10", rsp: "0x7ffd02b3e5c8", rax: "0x2f", ksp: "0xffffc90000b17e70" };
  const regs = (r: typeof EDITOR_REGS, whys: [string, string, string, string]) =>
    `<div class="cx-regs">${reg("rip", r.rip, whys[0])}${reg("rsp", r.rsp, whys[1], 150)}${reg("rax", r.rax, whys[2], 300)}${reg("kernel rsp", r.ksp, whys[3], 450)}</div>`;

  const steps: Step[] = [
    {
      caption: F.start,
      button: F.openFile,
      enter() {
        light(null);
        scene(START);
        flow.active("editor");
        panel.innerHTML = `${label(F.onCpu)}<div class="cx-regs">${reg("rip", EDITOR_REGS.rip, "")}${reg("rsp", EDITOR_REGS.rsp, "")}${reg("rax", "0x7", "")}${reg("rdi", "3", "")}</div>`;
      },
    },
    {
      pending: F.calling,
      caption: F.blocks,
      button: F.pickNext,
      async enter(ctx) {
        light("block");
        scene(START);
        flow.active("editor");
        panel.innerHTML = `${label("tasks.c")}<p class="cx-term">read(3, buf, 4096);</p>`;
        await flow.move(ctx, "editor", "kernel", "read()", "token");
        flow.active("kernel");
        scene({ ...START, editor: "blocked", vol: 1 });
        panel.insertAdjacentHTML("beforeend", row(false, "clock", F.sleeping) + row(true, "check", F.voluntary, 400));
        await ctx.wait(800);
      },
    },
    {
      pending: F.picking,
      caption: F.picks,
      button: F.saveRegs,
      async enter(ctx) {
        light("pick");
        scene({ ...START, editor: "blocked", vol: 1 });
        flow.active("kernel");
        const bar = (name: string, ms: number, best: boolean, d: number) =>
          `<div class="cx-vr reveal${best ? " best" : ""}" style="--d:${d}ms"><span class="lab">${name}</span><span class="cx-vr-track"><i style="--s:${ms / 60}"></i></span><span class="ms">${num(ms)} ms</span></div>`;
        panel.innerHTML = `${label(F.runQueue, ` <b>${F.vruntime}</b>`)}<div class="cx-vrs">${bar(T.page.compiler, 41.2, true, 0)}${bar(T.page.music, 57.8, false, 200)}</div>`;
        await ctx.wait(1400);
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.lowest));
        await ctx.wait(500);
      },
    },
    {
      pending: F.saving,
      caption: F.saved,
      button: F.switchMm,
      async enter(ctx) {
        light("save");
        scene({ ...START, editor: "blocked", vol: 1 });
        flow.active("kernel");
        panel.innerHTML = `${label(F.savedTo, " <b>pt_regs, task_struct</b>")}`;
        await flow.move(ctx, "editor", "kernel", "rip, rsp, rax…", "token");
        panel.insertAdjacentHTML("beforeend", regs(EDITOR_REGS, [F.resumeAt, F.userStack, F.readCall, F.kernelStack]));
        await ctx.wait(900);
      },
    },
    {
      pending: F.loadingCr3,
      caption: F.newTables,
      button: F.loadRegs,
      async enter(ctx) {
        light("mm");
        scene({ ...START, editor: "blocked", vol: 1 });
        flow.active("kernel");
        const p = pipe([{ k: "CR3", v: "0x1a3f000" }, { op: "switch_mm", icon: "layers", dur: 1200, color: "var(--amber)" }, { k: "CR3", v: "0x2b70000", cls: "cx-new" }]);
        panel.innerHTML = `${label(F.cr3)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:18px">${label(F.tlb)}<div class="compare" style="margin-top:0">
            <div><span class="lab">${F.before}</span><span class="val">${F.tlbBefore}</span></div>
            <div><span class="lab">${F.after}</span><span class="val bad">${F.tlbAfter}</span></div>
          </div></div><p class="cx-hint reveal" style="--d:400ms">${F.pcidNote}</p>`,
        );
        await ctx.wait(800);
      },
    },
    {
      pending: F.loading,
      caption: F.resumes,
      button: F.runCompiler,
      async enter(ctx) {
        light("load");
        scene({ ...START, editor: "blocked", vol: 1 });
        flow.active("kernel");
        panel.innerHTML = label(F.loaded, " <b>task_struct</b>");
        await flow.move(ctx, "kernel", "compiler", "rip, rsp, rax…", "token");
        flow.active("compiler");
        scene({ ...START, editor: "blocked", compiler: "running", vol: 1 });
        panel.insertAdjacentHTML("beforeend", regs(COMPILER_REGS, [F.resumeAt, F.userStack, "", F.kernelStack]));
        await ctx.wait(900);
      },
    },
    {
      pending: F.running,
      caption: F.coldCache,
      button: F.letSliceEnd,
      async enter(ctx) {
        light("cold");
        scene({ ...START, editor: "blocked", compiler: "running", vol: 1 });
        flow.active("compiler");
        panel.innerHTML = `${label(F.firstReads)}<div class="cx-reads"></div>`;
        const list = panel.querySelector<HTMLElement>(".cx-reads")!;
        // The first touches of each new line go to RAM, then the lines it just pulled in start to hit.
        const reads: [string, boolean, number][] = [
          ["tokens[0]", false, 95],
          ["ast->root", false, 110],
          ["symtab[17]", false, 102],
          ["tokens[1]", true, 1],
          ["tokens[2]", true, 1],
          ["ast->root->kids", true, 4],
        ];
        for (const [what, hit, ns] of reads) {
          await ctx.wait(450);
          list.insertAdjacentHTML(
            "beforeend",
            `<div class="cx-read-row reveal ${hit ? "hit" : "miss"}"><span class="what">${what}</span><span class="res">${svg(hit ? "check" : "x")}${hit ? F.hit : F.miss}</span><span class="ns">~${ns} ns</span></div>`,
          );
        }
        await ctx.wait(400);
      },
    },
    {
      pending: F.usingSlice,
      caption: F.preempted,
      button: F.wakeEditor,
      async enter(ctx) {
        light("tick");
        scene({ ...START, editor: "blocked", compiler: "running", vol: 1 });
        flow.active("compiler");
        panel.innerHTML = `${label(F.sliceUsed, " <b>4 ms</b>")}<div class="cx-slice"><i></i></div>`;
        await ctx.animate(panel.querySelector(".cx-slice i")!, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 2000, easing: "linear", fill: "forwards" });
        panel.insertAdjacentHTML("beforeend", row(false, "timer", F.timer));
        await flow.move(ctx, "compiler", "kernel", "timer IRQ", "bad");
        flow.active("kernel");
        scene({ editor: "blocked", compiler: "ready", music: "running", vol: 1, invol: 1 });
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.musicNext));
        await ctx.wait(500);
      },
    },
    {
      pending: F.diskDone,
      caption: F.woken,
      button: F.startOver,
      async enter(ctx) {
        light("wake");
        scene({ editor: "blocked", compiler: "ready", music: "running", vol: 1, invol: 1 });
        flow.active("kernel");
        panel.innerHTML = row(true, "hard-drive", F.irq);
        await flow.move(ctx, "kernel", "editor", "wake_up", "ok");
        flow.active(null);
        scene({ editor: "ready", compiler: "ready", music: "running", vol: 1, invol: 1 });
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:18px">${label(F.procStatus)}<p class="cx-term"><span class="dim">${T.page.editor}</span>
voluntary_ctxt_switches:    <span class="hl">1</span>
nonvoluntary_ctxt_switches: 0
<span class="dim">${T.page.compiler}</span>
voluntary_ctxt_switches:    0
nonvoluntary_ctxt_switches: <span class="hl">1</span></p></div>`,
        );
        await ctx.wait(600);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Pick a time slice ---------- */
{
  const sliceEl = byId("sl-slice");
  const nEl = byId("sl-n");
  const costEl = byId("sl-cost");
  const lane = byId("sl-lane");
  const status = byId("sl-status");
  const waitLine = byId("sl-wait-line");
  let slice = 4;
  let n = 3;
  let cost = 5;
  let last = "";

  const pct = (x: number) => `${num(x * 100, x < 0.01 ? 2 : 1)}%`;
  const ms = (x: number) => `${num(x, x < 10 ? 2 : 1)} ms`;

  function paint() {
    const r = roundOf(slice, n, cost);
    byId("sl-slice-now").innerHTML = `${num(slice)} <small>ms</small>`;
    byId("sl-n-now").textContent = String(n);
    byId("sl-cost-now").innerHTML = `${cost} <small>µs</small>`;
    byId("sl-round").textContent = ms(r.round);
    byId("sl-lost").textContent = pct(r.lost);
    byId("sl-wait").textContent = ms(r.wait);
    byId("sl-share").textContent = pct(r.perTask);
    byId("sl-rate").textContent = num(r.switchesPerSec, 0);

    // One round, to scale. A switch is usually far thinner than a pixel, so it gets a minimum width.
    const step = slice + cost / 1000;
    const parts: string[] = [];
    for (let k = 0; k < n; k++) {
      const left = ((k * step) / r.round) * 100;
      const width = (slice / r.round) * 100;
      parts.push(`<span class="cx-seg${k === 0 ? " first" : ""}" style="left:${left}%;width:${width}%">${k + 1}</span>`);
      parts.push(`<span class="cx-gap" style="left:${left + width}%;width:max(2px, ${((cost / 1000) / r.round) * 100}%)"></span>`);
    }
    const waitFrom = (slice / r.round) * 100;
    parts.push(`<span class="cx-wait" style="left:${waitFrom}%;width:${100 - waitFrom}%"></span>`);
    lane.innerHTML = parts.join("");
    waitLine.textContent = T.slice.waits(ms(r.wait));

    let tag: string;
    if (r.lost > LOST_LIMIT) {
      tag = "lost";
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${T.slice.overhead(pct(r.lost))}`;
    } else if (r.wait > WAIT_LIMIT) {
      tag = "wait";
      status.className = "status bad";
      status.innerHTML = `${svg("clock")}${T.slice.laggy(ms(r.wait))}`;
    } else {
      tag = "round";
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.slice.fine(pct(r.lost), ms(r.wait))}`;
    }
    if (tag !== last) {
      lightCode("round", tag);
      last = tag;
    }
  }

  const on = (el: HTMLElement, set: (v: number) => void) =>
    el.addEventListener("valuechange", (e) => {
      set(Number((e as CustomEvent<{ value: number }>).detail.value));
      paint();
    });
  on(sliceEl, (v) => (slice = v));
  on(nEl, (v) => (n = v));
  on(costEl, (v) => (cost = v));
  paint();
}

/* ---------- 03 Thread or process ---------- */
{
  const kindEl = byId("kind-input");
  const pcidEl = byId("pcid-input");
  const checks = byId("kind-checks");
  const status = byId("kind-status");
  const K = T.kind;
  let kind: "thread" | "process" = "process";
  let pcid = false;

  function paint() {
    const rows = [row(true, "cpu", K.saveRegs), row(true, "layers", K.kernelStack, 60)];
    if (kind === "thread") {
      rows.push(row(true, "check", K.sameMm, 120), row(true, "check", K.tlbKept, 180), row(true, "check", K.cacheWarm, 240));
      status.className = "status ok";
      status.innerHTML = `${svg("zap")}${K.cheaper}`;
      lightCode("kind", ["thread", "regs"]);
    } else {
      rows.push(row(false, "repeat", K.loadCr3, 120));
      rows.push(pcid ? row(true, "check", K.tlbTagged, 180) : row(false, "x", K.tlbFlushed, 180));
      rows.push(row(false, "x", K.cacheCold, 240));
      status.className = `status ${pcid ? "cx-warn" : "bad"}`;
      status.innerHTML = `${svg("warning")}${pcid ? K.pcidHelps : K.pricier}`;
      lightCode("kind", pcid ? ["process", "pcid", "regs"] : ["process", "regs"]);
    }
    checks.innerHTML = rows.join("");
  }

  const seg = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
  kindEl.addEventListener("valuechange", (e) => {
    kind = seg(e) === "thread" ? "thread" : "process";
    paint();
  });
  pcidEl.addEventListener("valuechange", (e) => {
    pcid = seg(e) === "on";
    paint();
  });
  paint();
}
