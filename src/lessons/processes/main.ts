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
import { esc, flash, label } from "../../kit/util";
import { forkLoop, treeLines } from "./tree";
import { copy } from "./copy";

const T = pick(copy);
const F = T.fork;
const S = T.share;

const byId = (id: string) => document.getElementById(id)!;
const row = (cls: "ok" | "bad" | "", icon: IconName, text: string, d = 0) =>
  `<div class="check-row ${cls} reveal" style="--d:${d}ms">${svg(icon)}${text}</div>`;

/* ---------- 01 fork, then exec ---------- */
{
  const root = byId("flow-fork");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { cmd: "" };
  const SHELL = 412;
  const CHILD = 413;
  const light = (tag: string | null) => {
    lightCode("shell", tag);
    lightCode("program", tag);
  };
  const dimChild = (on: boolean) => flow.node("child").toggleAttribute("data-dim", on);
  const input = () => panel.querySelector("input");
  const cmd = () => esc(state.cmd);

  type Ps = { pid: number; ppid: number; stat: "R" | "S" | "Z"; cmd: string; hot?: boolean };
  const table = (rows: Ps[]) =>
    `<div class="pr-ps">
      <div class="pr-ps-row pr-ps-head"><span>PID</span><span>PPID</span><span>STAT</span><span>CMD</span></div>
      ${rows
        .map(
          (r) =>
            `<div class="pr-ps-row${r.hot ? " pr-hot" : ""}"><span>${r.pid}</span><span>${r.ppid}</span><span class="pr-stat pr-stat-${r.stat}">${F.stat[r.stat]}</span><span>${r.cmd}</span></div>`,
        )
        .join("")}
    </div>`;
  const shell = (stat: Ps["stat"]): Ps => ({ pid: SHELL, ppid: 301, stat, cmd: "bash" });
  const tableBlock = (rows: Ps[]) => `<div data-ps>${label(F.table)}${table(rows)}</div>`;
  const setTable = (rows: Ps[]) => {
    const el = panel.querySelector<HTMLElement>("[data-ps]");
    if (!el) return;
    el.innerHTML = `${label(F.table)}${table(rows)}`;
    flash(el.querySelector(".pr-hot"));
  };

  let r: Runner;
  const steps: Step[] = [
    {
      caption: F.typeCmd,
      button: F.runIt,
      validate: () => input()!.reportValidity(),
      enter() {
        light("read");
        dimChild(true);
        flow.active("shell");
        panel.innerHTML = `${label(F.shellPid)}
          <ui-field class="field"><ui-field-label>${F.command}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.cmd)}" placeholder="${F.placeholder}" title="${F.cmdTitle}" pattern="[A-Za-z0-9._\\-]+" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
          <div style="margin-top:20px">${tableBlock([shell("S")])}</div>`;
        const el = input()!;
        el.addEventListener("input", () => (state.cmd = el.value.trim()));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: F.forking,
      caption: F.twoShells,
      button: F.runExec,
      async enter(ctx) {
        light("fork");
        dimChild(true);
        flow.active("shell");
        panel.innerHTML = tableBlock([shell("R")]);
        await flow.move(ctx, "shell", "kernel", "fork()");
        flow.active("kernel");
        dimChild(false);
        await flow.move(ctx, "kernel", "child", F.copyOf, "token");
        flow.active(["shell", "child"]);
        setTable([shell("R"), { pid: CHILD, ppid: SHELL, stat: "R", cmd: "bash", hot: true }]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${label(F.returns)}<div class="compare" style="margin-top:0">
            <div><span class="lab">${F.inParent}</span><span class="val">${CHILD}</span></div>
            <div><span class="lab">${F.inChild}</span><span class="val">0</span></div>
          </div></div>${row("ok", "copy", F.cow, 300)}`,
        );
      },
    },
    {
      pending: F.execing,
      caption: () => F.swapped(state.cmd),
      button: F.letFinish,
      async enter(ctx) {
        light("exec");
        dimChild(false);
        flow.active("child");
        panel.innerHTML = tableBlock([shell("S"), { pid: CHILD, ppid: SHELL, stat: "R", cmd: "bash" }]);
        await flow.move(ctx, "child", "kernel", `execvp("${state.cmd}")`, "token");
        flow.active("kernel");
        await flow.move(ctx, "kernel", "child", state.cmd);
        flow.active("child");
        setTable([shell("S"), { pid: CHILD, ppid: SHELL, stat: "R", cmd: cmd(), hot: true }]);
        panel.insertAdjacentHTML(
          "beforeend",
          `${row("ok", "rotate-ccw", F.dropsCopy)}${row("ok", "file-text", F.keepsFds, 250)}${row("", "clock", F.shellSleeps, 500)}`,
        );
      },
    },
    {
      pending: F.exiting,
      caption: () => F.zombie(state.cmd),
      button: F.callWait,
      async enter(ctx) {
        light("exit");
        dimChild(false);
        flow.active("child");
        panel.innerHTML = tableBlock([shell("S"), { pid: CHILD, ppid: SHELL, stat: "R", cmd: cmd() }]);
        await flow.move(ctx, "child", "kernel", "exit(0)", "ok");
        flow.active("kernel");
        dimChild(true);
        setTable([shell("S"), { pid: CHILD, ppid: SHELL, stat: "Z", cmd: `[${cmd()}] &lt;defunct&gt;`, hot: true }]);
        panel.insertAdjacentHTML("beforeend", row("", "warning", F.zombieRow));
        await flow.move(ctx, "kernel", "shell", "SIGCHLD", "token");
        flow.active("shell");
        panel.insertAdjacentHTML("beforeend", row("ok", "zap", F.sigchld));
      },
    },
    {
      pending: F.reaping,
      caption: F.reaped,
      button: F.startOver,
      async enter(ctx) {
        light("wait");
        dimChild(true);
        flow.active("kernel");
        panel.innerHTML = tableBlock([shell("S"), { pid: CHILD, ppid: SHELL, stat: "Z", cmd: `[${cmd()}] &lt;defunct&gt;` }]);
        await flow.move(ctx, "kernel", "shell", `${CHILD}, status 0`, "ok");
        flow.active("shell");
        setTable([{ ...shell("R"), hot: true }]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${label(F.waitReturned)}<div class="compare" style="margin-top:0">
            <div><span class="lab">pid</span><span class="val">${CHILD}</span></div>
            <div><span class="lab">${F.exitStatus}</span><span class="val">0</span></div>
          </div></div>${row("ok", "check", F.pidFree, 300)}`,
        );
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Processes copy memory, threads share it ---------- */
{
  type Mode = "procs" | "threads";
  type Who = "A" | "B";
  const modeEl = byId("sh-mode");
  const workersEl = byId("sh-workers");
  const memEl = byId("sh-mem");
  const status = byId("sh-status");
  const btn = {
    incA: byId("sh-inc-a"),
    incB: byId("sh-inc-b"),
    crash: byId("sh-crash"),
    reset: byId("sh-reset"),
  };
  const ADDR = "0x55d0c040";
  const PAGE_OLD = "0x1a3f000";
  const PAGE_NEW = "0x2b71000";
  const PID = { A: 2001, B: 2002 };

  let mode: Mode = "procs";
  let count = { A: 0, B: 0 }; // per process; threads use count.A for the one shared value
  let alive = { A: true, B: true };
  let copier: Who | null = null; // who wrote first after fork and got a private page
  let msg = { ok: true, text: "" };

  const seen = (w: Who) => (mode === "threads" ? count.A : count[w]);

  function reset() {
    count = { A: 0, B: 0 };
    alive = { A: true, B: true };
    copier = null;
    msg = { ok: true, text: `${svg("users")}${mode === "procs" ? S.startProc : S.startThread}` };
    lightCode(mode === "procs" ? "procs" : "threads", ["mem", "start"]);
    lightCode(mode === "procs" ? "threads" : "procs", null);
  }

  const memBox = (who: string, note: string, page: string, value: number | null, dead = false) =>
    `<div class="pr-mem-box${dead ? " pr-dead" : ""}">
      <div class="pr-mem-head"><b>${who}</b><span>${note}</span></div>
      <div class="compare" style="margin-top:0">
        <div><span class="lab">${S.virtual}</span><span class="val">&amp;count = ${ADDR}</span></div>
        <div><span class="lab">${S.physical}</span><span class="val">${page}</span></div>
        <div><span class="lab">${S.count}</span><span class="val">${value === null ? "-" : value}</span></div>
      </div>
    </div>`;

  function paint() {
    const card = (w: Who) => {
      const id = mode === "procs" ? S.pid(PID[w]) : S.tid(PID.A, PID[w]);
      const live = alive[w];
      return `<div class="pr-worker${live ? "" : " pr-dead"}" data-w="${w}">
        <div class="pr-worker-head"><span class="pr-worker-name">${w}</span><span class="pr-state ${live ? "run" : "dead"}">${live ? S.running : S.killed}</span></div>
        <div class="pr-worker-id">${id}</div>
        <div class="pr-worker-sees">${S.sees} <b>${live ? seen(w) : "-"}</b></div>
      </div>`;
    };
    workersEl.innerHTML = card("A") + card("B");

    if (mode === "threads") {
      const dead = !alive.A;
      memEl.innerHTML = memBox(S.memOf(PID.A), dead ? S.freed : S.sharedBy, PAGE_OLD, dead ? null : count.A, dead);
    } else if (!copier) {
      memEl.innerHTML = alive.B
        ? memBox(`${S.memOf(PID.A)}, ${S.memOf(PID.B)}`, S.cowShared, PAGE_OLD, count.A)
        : memBox(S.memOf(PID.A), S.usedBy("A"), PAGE_OLD, count.A) + memBox(S.memOf(PID.B), S.freed, "-", null, true);
    } else {
      const page = (w: Who) => (w === copier ? PAGE_NEW : PAGE_OLD);
      memEl.innerHTML =
        memBox(S.memOf(PID.A), S.ownCopy, page("A"), count.A) +
        (alive.B ? memBox(S.memOf(PID.B), S.ownCopy, page("B"), count.B) : memBox(S.memOf(PID.B), S.freed, "-", null, true));
    }

    btn.incA.toggleAttribute("disabled", !alive.A);
    btn.incB.toggleAttribute("disabled", !alive.B);
    btn.crash.toggleAttribute("disabled", !alive.B);
    status.className = `status ${msg.ok ? "ok" : "bad"}`;
    status.innerHTML = msg.text;
  }

  function inc(w: Who) {
    if (!alive[w]) return;
    lightCode(mode === "procs" ? "procs" : "threads", w === "A" ? "incA" : "incB");
    if (mode === "threads") {
      count.A++;
      msg = { ok: true, text: `${svg("check")}${S.incThread(w, count.A)}` };
    } else {
      count[w]++;
      const first = !copier && alive.A && alive.B;
      if (first) copier = w;
      msg = { ok: true, text: `${svg(first ? "copy" : "check")}${first ? S.firstWrite(w) : S.incProc(w, count.A, count.B)}` };
    }
    paint();
    flash(workersEl.querySelector(`[data-w="${w}"]`));
    flash(memEl);
  }

  function crash() {
    if (!alive.B) return;
    lightCode(mode === "procs" ? "procs" : "threads", "crash");
    if (mode === "threads") {
      alive = { A: false, B: false };
      msg = { ok: false, text: `${svg("x")}${S.crashThread}` };
    } else {
      alive.B = false;
      msg = { ok: true, text: `${svg("shield")}${S.crashProc}` };
    }
    paint();
    flash(workersEl);
  }

  modeEl.addEventListener("valuechange", (e) => {
    mode = ((e as CustomEvent<{ value: string | null }>).detail.value ?? mode) as Mode;
    reset();
    paint();
  });
  btn.incA.addEventListener("action", () => inc("A"));
  btn.incB.addEventListener("action", () => inc("B"));
  btn.crash.addEventListener("action", crash);
  btn.reset.addEventListener("action", () => {
    reset();
    paint();
  });
  reset();
  paint();
}

/* ---------- 03 fork() in a loop ---------- */
{
  const slider = byId("loop-slider");
  const nowEl = byId("loop-now");
  const treeEl = byId("loop-tree");
  const procsEl = byId("loop-procs");
  const kidsEl = byId("loop-kids");
  const hiEl = byId("loop-hi");
  const status = byId("loop-status");
  let n = 0;
  let prev = -1;

  function paint() {
    const { root, all } = forkLoop(n);
    nowEl.textContent = `n = ${n}`;
    treeEl.innerHTML = treeLines(root)
      .map(({ proc, prefix }) => {
        const newest = n > 0 && proc.born === n - 1;
        const fresh = newest && n > prev;
        const born = proc.born < 0 ? T.loop.original : T.loop.born(proc.born);
        return `<div class="pr-tree-line${fresh ? " reveal" : ""}"><span class="pr-branch">${prefix}</span><b>${proc.pid}</b> <span class="pr-born${newest ? " pr-newest" : ""}">${born}</span></div>`;
      })
      .join("");
    procsEl.textContent = String(all.length);
    kidsEl.textContent = String(all.length - 1);
    hiEl.textContent = String(all.length);
    status.className = "status ok";
    status.innerHTML = n === 0 ? `${svg("check")}${T.loop.none}` : `${svg("layers")}${T.loop.doubles(n, all.length)}`;
    lightCode("loop", n === 0 ? "print" : ["loop", "print"]);
    if (prev !== -1 && prev !== n) flash(procsEl);
    prev = n;
  }

  slider.addEventListener("valuechange", (e) => {
    n = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}
