import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label, short } from "../../kit/util";

const OPS = {
  trap: (dur = 1200): PipeNode => ({ op: "syscall", icon: "zap", dur, color: "var(--amber)" }),
  driver: (dur = 1400): PipeNode => ({ op: "driver", icon: "database", dur, color: "var(--green)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const bytesOf = (s: string) => new TextEncoder().encode(s);
const cStr = (s: string) => esc(JSON.stringify(s));
const hexBytes = (s: string, n = 16) => {
  const b = [...bytesOf(s)];
  const out = b
    .slice(0, n)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join(" ");
  return b.length > n ? out + " …" : out;
};

/* ---------- 01 A write() system call ---------- */
{
  const root = byId("flow-syscall");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const mode = byId("sys-mode");
  const state = { note: "" };
  const BUF = "0x7ffd3a10";
  const light = (tag: string | string[] | null) => {
    lightCode("app", tag);
    lightCode("kern", tag);
  };
  const ring = (r: 0 | 3) => (mode.dataset.ring = String(r));
  const len = () => bytesOf(state.note).length;
  const input = () => panel.querySelector("input");
  const reg = (k: string, v: string, why: string, d = 0) =>
    `<div class="reg reveal" style="--d:${d}ms"><span class="k">${k}</span><span class="v">${v}</span><span class="why">${why}</span></div>`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Write a short note, then try to put it on the disk yourself",
      button: "Write to the disk directly",
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("app");
        panel.innerHTML = `${label("Your app")}
          <ui-field class="field"><ui-field-label>Note</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.note)}" placeholder="Write a short note" maxlength="24" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.note = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: "Trying…",
      caption: "The CPU refuses. Code in ring 3 can't touch the disk, so the app dies",
      button: "Ask the kernel instead",
      async enter(ctx) {
        light("direct");
        flow.active("app");
        panel.innerHTML = `${label("The app runs")}<p class="term">outsb(0x1f0, ${cStr(short(state.note, 16))}, ${len()});</p>
          <div class="check-row bad reveal" style="--d:400ms">${svg("x")}I/O ports are for ring 0 only, so the CPU raises a fault</div>`;
        await ctx.wait(1400);
        await flow.move(ctx, "app", "kernel", "#GP fault", "bad");
        ring(0);
        flow.active("kernel");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row reveal">${svg("cog")}The kernel's fault handler kills the app</div>`);
        await flow.move(ctx, "kernel", "app", "SIGSEGV", "bad");
        ring(3);
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", `<p class="term reveal" style="margin-top:14px"><span class="dim">$ ./app</span>\n<span class="bad">Segmentation fault (core dumped)</span></p>`);
      },
    },
    {
      pending: "Calling write()…",
      caption: "libc puts the call number and the arguments in CPU registers",
      button: "Run syscall",
      async enter(ctx) {
        light("call");
        flow.active("app");
        panel.innerHTML = `${label("The app calls")}<p class="term">write(3, ${cStr(state.note)}, ${len()});</p>`;
        await flow.move(ctx, "app", "libc", `write(3, …, ${len()})`);
        flow.active("libc");
        light(["call", "regs"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div style="margin-top:16px">${label("CPU registers")}<div class="regs">${reg("rax", "1", "write is call 1")}${reg("rdi", "3", "the file", 250)}${reg("rsi", BUF, "your note", 500)}${reg("rdx", String(len()), "bytes", 750)}</div></div>`,
        );
        await ctx.wait(1400);
      },
    },
    {
      pending: "Trapping…",
      caption: "syscall flips the CPU to ring 0 and jumps into the kernel",
      button: "Check the request",
      async enter(ctx) {
        light("trap");
        flow.active("libc");
        const p = pipe([{ k: "mode", v: "ring 3", cls: "ring3" }, OPS.trap(1200), { k: "mode", v: "ring 0", cls: "ring0" }]);
        panel.innerHTML = `${label("The syscall instruction")}${p.html}`;
        await ctx.wait(p.end);
        ring(0);
        await flow.move(ctx, "libc", "kernel", "syscall", "token");
        flow.active("kernel");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}It lands on one fixed entry point. The app can't pick where</div>`);
      },
    },
    {
      pending: "Checking…",
      caption: "The kernel checks every argument. It trusts nothing from user space",
      button: "Write the bytes",
      async enter(ctx) {
        light("check");
        flow.active("kernel");
        panel.innerHTML = label("sys_write checks", ` <b>fd 3, ${BUF}, ${len()}</b>`);
        const rows = ["fd 3 is a file this process has open", "It was opened for writing", `${BUF} is in the app's own memory`];
        for (const text of rows) {
          await ctx.wait(600);
          panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${text}</div>`);
        }
        await ctx.wait(600);
      },
    },
    {
      pending: "Writing…",
      caption: "The file system picks a block and the driver sends it to the disk",
      button: "Return to the app",
      async enter(ctx) {
        light("driver");
        flow.active("kernel");
        const p = pipe([{ k: "note.txt", v: cStr(state.note) }, OPS.driver(1400), { k: "disk block", v: "sector 20480" }]);
        panel.innerHTML = `${label("vfs_write, then the disk driver")}${p.html}`;
        await ctx.wait(p.end);
        await flow.move(ctx, "kernel", "disk", `${len()} bytes`, "token");
        flow.active("disk");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label("On the disk")}<p class="term">${hexBytes(state.note)}</p></div>`);
        await ctx.wait(600);
      },
    },
    {
      pending: "Returning…",
      caption: "The byte count comes back and the CPU drops to ring 3",
      button: "Start over",
      async enter(ctx) {
        light("ret");
        flow.active("kernel");
        const n = len();
        panel.innerHTML = `${label("Return value")}<div class="regs">${reg("rax", String(n), "bytes written")}</div>`;
        await flow.move(ctx, "kernel", "libc", `rax = ${n}`, "ok");
        ring(3);
        flow.active("libc");
        await flow.move(ctx, "libc", "app", `n = ${n}`, "ok");
        flow.active("app");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${label("strace ./app")}<p class="term"><span class="dim">openat(AT_FDCWD, "note.txt", O_WRONLY|O_CREAT, 0644) =</span> 3\n<span class="dim">write(3, ${cStr(short(state.note, 16))}, ${n}) =</span> <span class="ok">${n}</span></p></div>`,
        );
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      ring(i >= 4 ? 0 : 3);
      flow.node("libc").toggleAttribute("data-dim", i === 1);
      if (i === 0) light(null);
    },
  });
  r.go(0);
}

/* ---------- 02 Rings ---------- */
{
  type Try = "add" | "own" | "kernel" | "disk";
  const TRIES: Record<Try, { ok: boolean; status: string; detail: string }> = {
    add: { ok: true, status: "Allowed in ring 3", detail: "Plain math runs straight on the CPU. No kernel needed" },
    own: { ok: true, status: "Allowed in ring 3", detail: "The page table maps these pages to this app, so it can read and write them" },
    kernel: { ok: false, status: "Page fault, then SIGSEGV", detail: "Kernel pages are marked supervisor only. The CPU faults and the kernel kills the app" },
    disk: { ok: false, status: "#GP fault, then SIGSEGV", detail: "in and out are ring 0 instructions. The CPU faults before a byte leaves" },
  };
  const picker = byId("ring-input");
  const rings = byId("rings");
  const status = byId("ring-status");
  const detail = byId("ring-detail");
  let kind: Try = "add";
  let first = true;

  function paint() {
    const t = TRIES[kind];
    rings.querySelectorAll<HTMLElement>("[data-item]").forEach((el) => {
      if (el.dataset.item === kind) el.dataset.state = t.ok ? "ok" : "bad";
      else el.removeAttribute("data-state");
    });
    rings.toggleAttribute("data-blocked", !t.ok);
    status.className = `status ${t.ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(t.ok ? "check" : "x")}${t.status}`;
    detail.textContent = t.detail;
    if (!first) flash(rings.querySelector(`[data-item="${kind}"]`));
    first = false;
    lightCode("rings", kind);
  }

  picker.addEventListener("valuechange", (e) => {
    kind = ((e as CustomEvent<{ value: string | null }>).detail.value ?? kind) as Try;
    paint();
  });
  paint();
}

/* ---------- 03 Scheduler ---------- */
{
  type Who = "a" | "b";
  type Regs = { pc: string; sp: string; rax: number };
  type Snap = { cpu: Who | null; regs: Regs | null; a: Regs | null; b: Regs | null; kernel?: boolean };
  const root = byId("flow-sched");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const NAME: Record<Who, string> = { a: "Music", b: "Zip" };
  const A = (rax: number): Regs => ({ pc: rax ? "0x40114a" : "0x401136", sp: "0x7ffd5e10", rax });
  const B = (rax: number): Regs => ({ pc: rax ? "0x4011c4" : "0x4011a8", sp: "0x7ffc9a40", rax });
  const A_RUN = 96;
  const B_RUN = 80;
  const SLICE_MS = 2400;
  const light = (tag: string | string[] | null) => {
    lightCode("programs", tag);
    lightCode("sched", tag);
  };

  const cell = (k: string, v: string, attr = "") => `<div class="reg"><span class="k">${k}</span><span class="v"${attr}>${v}</span></div>`;
  const regsHtml = (r: Regs | null) =>
    r
      ? `<div class="regs three" data-cpu-regs>${cell("pc", r.pc)}${cell("sp", r.sp)}${cell("rax", String(r.rax), " data-rax")}</div>`
      : `<div class="regs three empty" data-cpu-regs>${cell("pc", "·")}${cell("sp", "·")}${cell("rax", "·")}</div>`;
  const taskHtml = (who: Who, s: Snap) => {
    const saved = s[who];
    const onCpu = s.cpu === who;
    const tag = onCpu ? (s.kernel ? "interrupted" : "running") : "ready";
    const body = saved
      ? `<div class="compare"><div><span class="lab">pc</span><span class="val">${saved.pc}</span></div><div><span class="lab">sp</span><span class="val">${saved.sp}</span></div><div><span class="lab">rax</span><span class="val">${saved.rax}</span></div></div>`
      : `<p class="on-cpu">Its registers are on the CPU</p>`;
    return `<div class="task" data-task="${who}"><div class="task-head"><span class="task-name">${NAME[who]}</span><span class="task-state ${tag === "running" ? "run" : tag}">${tag}</span></div>${body}</div>`;
  };
  function render(s: Snap, title: string, slice = false) {
    panel.innerHTML = `${label("CPU registers", ` <b>${title}</b>`)}${slice ? `<div class="slice"><i></i></div>` : ""}${regsHtml(s.regs)}
      <div class="tasks">${taskHtml("a", s)}${taskHtml("b", s)}</div><div data-extra></div>`;
  }
  const extra = () => panel.querySelector<HTMLElement>("[data-extra]")!;

  // Fills the slice bar while rax counts up, the way the program's loop would.
  async function runSlice(ctx: Ctx, from: number, to: number) {
    const bar = panel.querySelector<HTMLElement>(".slice i")!;
    const rax = panel.querySelector<HTMLElement>("[data-rax]")!;
    const ticks = 16;
    const count = (async () => {
      for (let k = 1; k <= ticks; k++) {
        await ctx.wait(SLICE_MS / ticks);
        rax.textContent = String(Math.round(from + ((to - from) * k) / ticks));
      }
    })();
    await Promise.all([ctx.animate(bar, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: SLICE_MS, easing: "linear", fill: "forwards" }), count]);
  }

  const start: Snap = { cpu: "a", regs: A(0), a: null, b: B(0) };
  const steps: Step[] = [
    {
      caption: "Music and Zip both loop forever. Neither one gives the CPU back",
      button: "Run Music",
      enter() {
        light(null);
        flow.active(["a", "cpu"]);
        render(start, "Music", true);
      },
    },
    {
      pending: "Running Music…",
      caption: "Music runs for one 4 ms slice while Zip waits",
      button: "Fire the timer",
      async enter(ctx) {
        light("runA");
        flow.active(["a", "cpu"]);
        render(start, "Music", true);
        await runSlice(ctx, 0, A_RUN);
      },
    },
    {
      pending: "Interrupting…",
      caption: "The timer interrupts the CPU and the kernel takes over",
      button: "Save Music",
      async enter(ctx) {
        light("tick");
        flow.active("cpu");
        render({ cpu: "a", regs: A(A_RUN), a: null, b: B(0), kernel: true }, "Music, interrupted");
        extra().innerHTML = `<div class="check-row reveal">${svg("zap")}IRQ 0 from the timer. The CPU jumps into the kernel</div>`;
        await ctx.wait(1000);
        light(["tick", "pick"]);
        extra().insertAdjacentHTML("beforeend", `<div class="check-row reveal">${svg("cog")}pick_next_task() picks Zip</div>`);
        await ctx.wait(600);
      },
    },
    {
      pending: "Saving…",
      caption: "The kernel saves Music's registers into Music's task",
      button: "Load Zip",
      async enter(ctx) {
        light("save");
        flow.active("cpu");
        render({ cpu: "a", regs: A(A_RUN), a: null, b: B(0), kernel: true }, "Music, interrupted");
        await flow.move(ctx, "cpu", "a", "pc sp rax");
        flow.active("a");
        render({ cpu: null, regs: null, a: A(A_RUN), b: B(0), kernel: true }, "kernel");
        flash(panel.querySelector('[data-task="a"]'));
      },
    },
    {
      pending: "Loading…",
      caption: "Then it loads Zip's saved registers onto the CPU",
      button: "Run Zip",
      async enter(ctx) {
        light("load");
        flow.active("b");
        render({ cpu: null, regs: null, a: A(A_RUN), b: B(0), kernel: true }, "kernel");
        await flow.move(ctx, "b", "cpu", "pc sp rax");
        flow.active(["b", "cpu"]);
        render({ cpu: "b", regs: B(0), a: A(A_RUN), b: null }, "Zip", true);
        flash(panel.querySelector("[data-cpu-regs]"));
      },
    },
    {
      pending: "Running Zip…",
      caption: `Zip gets its 4 ms. Music stays frozen at frame ${A_RUN}`,
      button: "Fire the timer again",
      async enter(ctx) {
        light("runB");
        flow.active(["b", "cpu"]);
        render({ cpu: "b", regs: B(0), a: A(A_RUN), b: null }, "Zip", true);
        await runSlice(ctx, 0, B_RUN);
      },
    },
    {
      pending: "Switching back…",
      caption: `Music goes on from frame ${A_RUN}, as if it never stopped`,
      button: "Start over",
      async enter(ctx) {
        light(["tick", "pick"]);
        flow.active("cpu");
        render({ cpu: "b", regs: B(B_RUN), a: A(A_RUN), b: null, kernel: true }, "Zip, interrupted");
        await ctx.wait(800);
        light("save");
        await flow.move(ctx, "cpu", "b", "pc sp rax");
        render({ cpu: null, regs: null, a: A(A_RUN), b: B(B_RUN), kernel: true }, "kernel");
        flash(panel.querySelector('[data-task="b"]'));
        light("load");
        await flow.move(ctx, "a", "cpu", "pc sp rax");
        light(["load", "resume"]);
        flow.active(["a", "cpu"]);
        render({ cpu: "a", regs: A(A_RUN), a: null, b: B(B_RUN) }, "Music");
        flash(panel.querySelector("[data-cpu-regs]"));
        extra().innerHTML = `<div class="check-row ok reveal">${svg("check")}Each program thinks it has the CPU to itself</div>`;
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}

/* ---------- 04 Permissions ---------- */
{
  type User = "ana" | "budi" | "guest" | "root";
  type Want = "read" | "write";
  type Class = "owner" | "group" | "other";
  const USERS: Record<User, { id: string; cls: Class | "root" }> = {
    ana: { id: "uid=1000(ana) gid=20(staff)", cls: "owner" },
    budi: { id: "uid=1001(budi) gid=20(staff)", cls: "group" },
    guest: { id: "uid=1002(guest) gid=100(users)", cls: "other" },
    root: { id: "uid=0(root) gid=0(root)", cls: "root" },
  };
  const BITS: Record<Class, string> = { owner: "rw-", group: "r--", other: "---" };
  const WHO: Record<Class, string> = {
    owner: "ana owns the file",
    group: "budi is in group staff",
    other: "guest isn't the owner or in staff",
  };
  const userInput = byId("perm-user");
  const wantInput = byId("perm-want");
  const ls = byId("perm-ls");
  const idEl = byId("perm-id");
  const trace = byId("perm-trace");
  const why = byId("perm-why");
  let user: User = "ana";
  let want: Want = "read";
  let first = true;

  function paint() {
    const u = USERS[user];
    const cls = u.cls;
    const bits = cls === "root" ? null : BITS[cls];
    const allowed = bits === null || bits[want === "read" ? 0 : 1] !== "-";
    const triad = (c: Class) => `<span class="${c}${cls === c ? ` used ${allowed ? "yes" : "no"}` : ""}">${BITS[c]}</span>`;
    ls.innerHTML = `-${triad("owner")}${triad("group")}${triad("other")} 1 ana staff 42 notes.txt`;
    idEl.innerHTML = `<span class="dim">$ id</span>  ${u.id}`;
    const flag = want === "read" ? "O_RDONLY" : "O_WRONLY";
    trace.innerHTML = `<span class="dim">openat(AT_FDCWD, "notes.txt", ${flag}) =</span> ${allowed ? `<span class="ok">3</span>` : `<span class="bad">-1 EACCES (Permission denied)</span>`}`;
    why.className = `check-row ${allowed ? "ok" : "bad"}`;
    why.innerHTML =
      svg(allowed ? "check" : "x") +
      (cls === "root"
        ? "root skips the bits, so the kernel says yes"
        : `${WHO[cls]}, so the ${cls} bits ${bits} apply. ${allowed ? `They allow ${want}` : `No ${want} bit, so EACCES`}`);
    lightCode("perm-kern", cls === "root" ? "root" : [cls, allowed ? "allow" : "deny"]);
    lightCode("perm-app", allowed ? ["open", "ok"] : ["open", "fail"]);
    if (!first) flash(trace);
    first = false;
  }

  userInput.addEventListener("valuechange", (e) => {
    user = ((e as CustomEvent<{ value: string | null }>).detail.value ?? user) as User;
    paint();
  });
  wantInput.addEventListener("valuechange", (e) => {
    want = ((e as CustomEvent<{ value: string | null }>).detail.value ?? want) as Want;
    paint();
  });
  paint();
}
