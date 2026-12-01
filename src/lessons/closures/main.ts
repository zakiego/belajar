import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { makeCounter, makeSharedCounter, resetSharedCount, runLoop, type Counter, type Decl } from "./closures";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

// A box that rises in after `d` ms, or sits still when d is undefined.
const box = (kind: string, small: string, big: string, d?: number) =>
  `<div class="cl-box cl-${kind}${d === undefined ? "" : " reveal"}"${d === undefined ? "" : ` style="--d:${d}ms"`}><small>${small}</small><span>${big}</span></div>`;
// A short arrow that draws itself after `d` ms, or is already drawn when d is undefined.
const arrow = (d?: number) =>
  `<svg class="pipe-arrow${d === undefined ? " cl-still" : ""}" viewBox="0 0 26 12" style="--d:${d ?? 0}ms" aria-hidden="true"><path d="M1 6H24" pathLength="1"/><path d="M19.5 1.5 24.5 6 19.5 10.5" pathLength="1"/></svg>`;
const setStatus = (el: HTMLElement, kind: "" | "ok" | "bad", text: string, icon?: IconName) => {
  el.className = `status ${kind}`;
  el.innerHTML = (icon ? svg(icon) : "") + text;
};

/* ---------- 01 A function that remembers ---------- */
{
  const root = byId("flow-closure");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const light = (tags: string | string[] | null) => lightCode("counter", tags);

  // One line of memory: a variable, the function it holds, the scope that function links to.
  type Row = { name?: string; fn?: boolean; scope: number; count: number };
  const C1: Row = { name: "c1", fn: true, scope: 1, count: 0 };
  let stackEl: HTMLElement;
  let rowsEl: HTMLElement;
  let noteEl: HTMLElement;

  function base() {
    panel.innerHTML = `${label(F.stack)}<div class="cl-stack" data-stack></div>
      <div class="cl-mem">${label(F.memory)}<div class="cl-rows" data-rows></div></div>
      <div class="cl-notes" data-note></div>`;
    stackEl = panel.querySelector("[data-stack]")!;
    rowsEl = panel.querySelector("[data-rows]")!;
    noteEl = panel.querySelector("[data-note]")!;
  }
  function setStack(frames: string[], fresh = false) {
    stackEl.innerHTML = frames
      .map((f, k) => {
        const top = k === frames.length - 1;
        return `<span class="cl-frame${top ? " top" : ""}${top && fresh ? " reveal" : ""}">${esc(f)}</span>`;
      })
      .join("");
  }
  // fresh: which parts rise in, keyed "row:part", with their delay in ms
  function setRows(rows: Row[], fresh: Record<string, number> = {}) {
    if (!rows.length) {
      rowsEl.innerHTML = `<p class="cl-empty">${F.nothing}</p>`;
      return;
    }
    rowsEl.innerHTML = rows
      .map((r, k) => {
        const f = (part: string) => fresh[`${k}:${part}`];
        const after = (part: string) => (f(part) === undefined ? undefined : f(part)! + 250);
        const blank = "<span></span>";
        return `<div class="cl-row">
          ${r.name ? box("var", "const", r.name, f("name")) : blank}
          ${r.name ? arrow(after("name")) : blank}
          ${r.fn ? box("fn", "function", "inc", f("fn")) : blank}
          ${r.fn ? arrow(after("fn")) : blank}
          ${box("scope", F.scope(r.scope), `count = <b class="cl-count" data-count="${k}">${r.count}</b>`, f("scope"))}
        </div>`;
      })
      .join("");
  }
  const note = (icon: IconName, text: string, d = 0) =>
    noteEl.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal" style="--d:${d}ms">${svg(icon)}${text}</div>`);
  async function popFrame(ctx: Ctx) {
    const top = stackEl.lastElementChild;
    if (top) {
      await ctx.animate(top, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], {
        duration: 400,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        fill: "forwards",
      });
    }
    setStack([...stackEl.children].slice(0, -1).map((el) => el.textContent ?? ""));
  }

  // c1() runs inc on the stack, which bumps count in scope #1 from `from` to from + 1.
  const callStep = (from: number, tag: string, caption: string, button: string, after?: string): Step => ({
    pending: F.running,
    caption,
    button,
    async enter(ctx) {
      light(tag);
      base();
      setStack(["global"]);
      setRows([{ ...C1, count: from }]);
      await ctx.wait(300);
      setStack(["global", "inc()"], true);
      await ctx.wait(800);
      light([tag, "body"]);
      const el = rowsEl.querySelector<HTMLElement>('[data-count="0"]')!;
      el.textContent = String(from + 1);
      flash(el);
      await ctx.wait(700);
      await popFrame(ctx);
      if (after) note("lock", after);
    },
  });

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.callIt,
      enter() {
        light(null);
        base();
        setStack(["global"]);
        setRows([]);
      },
    },
    {
      pending: F.calling,
      caption: F.freshScope,
      button: F.createInc,
      async enter(ctx) {
        light("call");
        base();
        setStack(["global"]);
        setRows([]);
        await ctx.wait(300);
        setStack(["global", "makeCounter()"], true);
        setRows([{ scope: 1, count: 0 }], { "0:scope": 400 });
        await ctx.wait(1100);
      },
    },
    {
      caption: F.keepsLink,
      button: F.returnInc,
      async enter(ctx) {
        light("inc");
        base();
        setStack(["global", "makeCounter()"]);
        setRows([{ fn: true, scope: 1, count: 0 }], { "0:fn": 0 });
        note("check", F.envLink, 800);
        await ctx.wait(1300);
      },
    },
    {
      pending: F.returning,
      caption: F.frameGone,
      button: F.callC1,
      async enter(ctx) {
        light(["return", "c1"]);
        base();
        setStack(["global", "makeCounter()"]);
        setRows([{ fn: true, scope: 1, count: 0 }]);
        await ctx.wait(300);
        await popFrame(ctx);
        setRows([C1], { "0:name": 0 });
        note("check", F.kept, 700);
        await ctx.wait(1100);
      },
    },
    callStep(0, "call1", F.bumped1, F.callAgain),
    callStep(1, "call2", F.bumped2, F.makeC2, F.private),
    {
      pending: F.calling,
      caption: F.secondScope,
      button: F.startOver,
      async enter(ctx) {
        light("c2");
        base();
        const r1 = { ...C1, count: 2 };
        setStack(["global"]);
        setRows([r1]);
        await ctx.wait(300);
        setStack(["global", "makeCounter()"], true);
        setRows([r1, { scope: 2, count: 0 }], { "1:scope": 400 });
        await ctx.wait(1100);
        setRows([r1, { fn: true, scope: 2, count: 0 }], { "1:fn": 0 });
        await ctx.wait(800);
        await popFrame(ctx);
        setRows([r1, { name: "c2", fn: true, scope: 2, count: 0 }], { "1:name": 0 });
        note("check", F.separate, 600);
        await ctx.wait(900);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Build some counters ---------- */
{
  type Mode = "own" | "shared";
  const MAX = 4;
  const F = T.factory;
  const modeEl = byId("cf-mode");
  const list = byId("cf-list");
  const countEl = byId("cf-count");
  const status = byId("cf-status");
  const newWrap = byId("cf-new");
  let mode: Mode = "own";
  let counters: Counter[] = [];
  let clicks = 0;

  function paintStatus() {
    if (!counters.length) setStatus(status, "", F.start);
    else if (!clicks) setStatus(status, "", F.press);
    else if (mode === "own") setStatus(status, "ok", F.own, "check");
    else if (counters.length < 2) setStatus(status, "", F.oneShared);
    else setStatus(status, "bad", F.shared, "warning");
  }
  // Every row reads its own counter. In shared mode they all read the same binding.
  function paintValues() {
    list.querySelectorAll<HTMLElement>("[data-val]").forEach((b, k) => {
      const v = String(counters[k].peek());
      if (b.textContent === v) return;
      b.textContent = v;
      flash(b);
    });
  }
  function reset(m: Mode) {
    mode = m;
    counters = [];
    clicks = 0;
    resetSharedCount();
    list.innerHTML = `<p class="cl-empty">${F.empty}</p>`;
    countEl.textContent = `0 / ${MAX}`;
    newWrap.toggleAttribute("disabled", false);
    document.querySelectorAll<HTMLElement>("#factory [data-variant]").forEach((el) => (el.hidden = el.dataset.variant !== m));
    lightCode(m, null);
    paintStatus();
  }

  newWrap.addEventListener("action", () => {
    if (counters.length >= MAX) return;
    const c = mode === "own" ? makeCounter() : makeSharedCounter();
    counters.push(c);
    const k = counters.length - 1;
    const name = `c${k + 1}`;
    if (k === 0) list.innerHTML = "";
    list.insertAdjacentHTML(
      "beforeend",
      `<div class="cl-counter reveal"><span class="cl-cname">${name}</span><span class="cl-cval">count = <b data-val>${c.peek()}</b></span><ui-button data-k="${k}"><button type="button" class="btn btn-secondary" aria-label="${esc(F.add(name))}">+1</button></ui-button></div>`,
    );
    countEl.textContent = `${counters.length} / ${MAX}`;
    newWrap.toggleAttribute("disabled", counters.length >= MAX);
    lightCode(mode, "make");
    paintStatus();
  });
  list.addEventListener("action", (e) => {
    const k = Number((e.target as HTMLElement).closest<HTMLElement>("[data-k]")?.dataset.k);
    if (!counters[k]) return;
    counters[k].inc();
    clicks++;
    paintValues();
    lightCode(mode, "inc");
    paintStatus();
  });
  modeEl.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if ((v === "own" || v === "shared") && v !== mode) reset(v);
  });
  reset("own");
}

/* ---------- 03 The var-in-a-loop bug ---------- */
{
  const L = T.loop;
  const ROW = 40;
  const GAP = 8;
  const WIRE = 64;
  const declEl = byId("lp-decl");
  const lenEl = byId("lp-len");
  const lenNow = byId("lp-n");
  const diagram = byId("lp-diagram");
  const out = byId("lp-out");
  const status = byId("lp-status");
  const runWrap = byId("lp-run");
  let decl: Decl = "var";
  let n = 3;
  let seq = 0;

  function idle() {
    seq++;
    lenNow.textContent = `n = ${n}`;
    diagram.innerHTML = `<p class="cl-empty">${L.notRun}</p>`;
    out.innerHTML = `<span class="cl-empty">${L.notRun}</span>`;
    runWrap.toggleAttribute("disabled", false);
    setStatus(status, "", L.idle);
    lightCode("loop", decl);
  }

  // fns on the left, the i binding(s) they close over on the right, wires drawn between.
  function draw(printed: number[]) {
    const h = n * ROW + (n - 1) * GAP;
    const y = (k: number) => k * (ROW + GAP) + ROW / 2;
    const fns = printed.map((_, k) => box("fn", L.callback, `fn${k}`, k * 120)).join("");
    const wireAt = (k: number) => 300 + k * 120;
    const wires = printed
      .map((_, k) => {
        const y1 = y(k);
        const y2 = decl === "var" ? h / 2 : y1;
        return `<path d="M0 ${y1} C${WIRE / 2} ${y1} ${WIRE / 2} ${y2} ${WIRE} ${y2}" pathLength="1" style="--d:${wireAt(k)}ms"/>`;
      })
      .join("");
    const binds =
      decl === "var"
        ? box("scope", L.onlyI, `i = ${printed[0]}`, 300)
        : printed.map((v, k) => box("scope", L.pass(k), `i = ${v}`, wireAt(k) + 200)).join("");
    diagram.innerHTML = `<div class="cl-loop" style="--h:${h}px">
        <div class="cl-col">${fns}</div>
        <svg class="cl-wires" width="${WIRE}" height="${h}" viewBox="0 0 ${WIRE} ${h}" aria-hidden="true">${wires}</svg>
        <div class="cl-col${decl === "var" ? " one" : ""}">${binds}</div>
      </div>`;
    const outAt = wireAt(n) + 500;
    out.innerHTML = printed
      .map((v, k) => `<span class="cl-print reveal${v === k ? "" : " bad"}" style="--d:${outAt + k * 150}ms"><i>&gt;</i> ${v}</span>`)
      .join("");
  }

  runWrap.addEventListener("action", async () => {
    const id = ++seq;
    runWrap.toggleAttribute("disabled", true);
    setStatus(status, "", L.running);
    const printed = await runLoop(decl, n);
    if (id !== seq) return;
    draw(printed);
    runWrap.toggleAttribute("disabled", false);
    if (decl === "var") setStatus(status, "bad", L.varResult(printed[0]), "x");
    else setStatus(status, "ok", L.letResult, "check");
  });
  declEl.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (v !== "var" && v !== "let") return;
    decl = v;
    idle();
  });
  lenEl.addEventListener("valuechange", (e) => {
    const v = Number((e as CustomEvent<{ value: number }>).detail.value);
    if (v === n) return;
    n = v;
    idle();
  });
  idle();
}
