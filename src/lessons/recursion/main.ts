import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { countdown, factorialEvents, nAt, stackLimit, sumLoop, sumRecursive, type Base, type FrameView, type StackEvent } from "./stack";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
const FIELD_ATTRS = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" autocomplete="off" autocapitalize="off" spellcheck="false"`;

/* ---------- 01 Push frames down, unwind back up ---------- */
{
  const root = byId("flow-stack");
  const stackEl = byId("walk-stack");
  const depthEl = byId("walk-depth");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const W = T.walk;
  const state = { raw: "", n: 4, events: [] as StackEvent[] };
  const light = (tag: string | string[] | null) => lightCode("factorial", tag);
  const input = () => panel.querySelector("input");

  const frameLine = (f: FrameView) => (f.kind === "wait" ? W.waiting(f.n) : f.kind === "base" ? W.base : W.ret(f.n, f.got!, f.value!));

  // Bottom frame first in the DOM; CSS stacks them so the newest sits on top.
  function drawStack(frames: FrameView[], fresh = false) {
    stackEl.innerHTML = frames.length
      ? frames
          .map((f, i) => {
            const top = i === frames.length - 1;
            return `<div class="rc-frame${top ? " top" : ""}${top && fresh ? " fresh" : ""}" data-kind="${f.kind}"><span class="rc-fn">factorial(${f.n})</span><span class="rc-line">${frameLine(f)}</span></div>`;
          })
          .join("")
      : `<div class="rc-empty">${W.empty}</div>`;
    depthEl.textContent = W.depth(frames.length);
  }

  // What the original call has worked out so far, e.g. 4 × 3 × factorial(2).
  function expr(ev: StackEvent) {
    const n = state.n;
    const chain = (from: number, to: number) => Array.from({ length: Math.max(0, from - to + 1) }, (_, i) => from - i);
    if (ev.kind === "call") return [...chain(n, ev.n), `factorial(${ev.n - 1})`].join(" × ");
    if (ev.kind === "base") return [...chain(n, 2), 1].join(" × ");
    if (ev.kind === "return") return [...chain(n, ev.n + 1), ev.value].join(" × ");
    return String(ev.value);
  }

  // Slides the top frame out, the way a return pops it.
  async function pop(ctx: Ctx, frames: FrameView[]) {
    drawStack(frames);
    const top = stackEl.querySelector(".rc-frame.top");
    if (!top) return;
    await ctx.animate(top, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-10px)" }], { duration: 450, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "forwards" });
  }

  const eventStep = (k: number): Step => {
    const ev = () => state.events[k];
    const next = () => state.events[k + 1];
    return {
      pending: () => (ev().kind === "return" || ev().kind === "done" ? W.returning : W.calling),
      caption: () => {
        const e = ev();
        if (e.kind === "call") return W.pushed(e.n);
        if (e.kind === "base") return W.baseHit;
        if (e.kind === "return") return W.returned(e.n, e.frames.at(-1)!.got!, e.value);
        return W.done(state.n, e.value);
      },
      button: () => {
        const nx = next();
        if (!nx) return W.startOver;
        return nx.kind === "call" || nx.kind === "base" ? W.nextCall : nx.kind === "return" ? W.unwind : W.finish;
      },
      async enter(ctx) {
        const e = ev();
        panel.innerHTML = "";
        if (e.kind === "return" || e.kind === "done") {
          light("ret");
          await pop(ctx, state.events[k - 1].frames);
        }
        light(e.kind === "call" ? (k === 0 ? ["start", "call"] : "call") : e.kind === "base" ? "base" : e.kind === "return" ? "ret" : "done");
        drawStack(e.frames, e.kind === "call" || e.kind === "base");
        panel.innerHTML = `${label(e.kind === "done" ? W.answer : `factorial(${state.n})`)}<pre class="rc-expr reveal">${esc(expr(e))}</pre>`;
        await ctx.wait(500);
      },
    };
  };

  // How many steps depends on n, so Next on the first step rebuilds the list in place.
  // The runner reads `steps` live, so the counter and the last step follow.
  const steps: Step[] = [];
  const plan = () => {
    state.n = Number(state.raw.trim());
    state.events = factorialEvents(state.n);
    steps.length = 1;
    state.events.forEach((_, k) => steps.push(eventStep(k)));
  };

  let r: Runner;
  steps.push({
    caption: W.pick,
    button: W.call,
    validate: () => {
      if (!input()!.reportValidity()) return false;
      plan();
      return true;
    },
    enter() {
      light(null);
      drawStack([]);
      panel.innerHTML = `<ui-field class="field"><ui-field-label>${W.nLabel}</ui-field-label><ui-input><input ${FIELD_ATTRS} type="text" inputmode="numeric" pattern="[1-5]" value="${esc(state.raw)}" placeholder="4" maxlength="1" required /></ui-input></ui-field>`;
      const el = input()!;
      el.addEventListener("input", () => (state.raw = el.value));
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        r.advance();
      });
    },
  });
  // Placeholder tail until n is picked: factorial(4) takes 8 steps after this one.
  for (let k = 0; k < 8; k++) steps.push({ caption: "", button: "" });
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Base case ---------- */
{
  const input = byId("base-input") as HTMLInputElement;
  const kindEl = byId("base-kind");
  const stepEl = byId("base-step");
  const trailEl = byId("base-trail");
  const depthEl = byId("base-depth");
  const status = byId("base-status");
  let base: Base = "le";
  let step = 1;

  function reset() {
    trailEl.innerHTML = "";
    depthEl.textContent = "";
    status.className = "status";
    status.textContent = T.base.write;
    lightCode("countdown", base === "none" ? null : base);
  }

  function run() {
    if (!input.reportValidity()) return;
    const start = Number(input.value.trim());
    const res = countdown(start, base, step);
    const chips = res.trail.map((n) => `<span class="rc-chip">countdown(${n})</span>`);
    if (res.depth > res.trail.length) chips.push(`<span class="rc-chip more">… ${formatNumber(res.depth - res.trail.length)}</span>`);
    if (!res.ok) chips.push(`<span class="rc-chip bad">${esc(res.error)}</span>`);
    trailEl.innerHTML = chips.join(`<span class="rc-arrow" aria-hidden="true">→</span>`);
    depthEl.textContent = formatNumber(res.depth);
    depthEl.className = `val${res.ok ? "" : " bad"}`;
    flash(depthEl);
    lightCode("countdown", base === "none" ? "call" : [base, "call"]);
    if (res.ok) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.base.ok(res.depth)}`;
    } else {
      const skipped = base === "eq" && step === 2 && start % 2 === 1;
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${skipped ? T.base.skipped : T.base.overflow}`;
    }
  }

  kindEl.addEventListener("valuechange", (e) => {
    base = (segValue(e) ?? base) as Base;
    reset();
  });
  stepEl.addEventListener("valuechange", (e) => {
    step = Number(segValue(e) ?? step);
    reset();
  });
  input.addEventListener("input", reset);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    run();
  });
  byId("base-run").addEventListener("action", run);
  reset();
}

/* ---------- 03 Run out of stack ---------- */
{
  const slider = byId("of-slider");
  const styleEl = byId("of-style");
  const nEl = byId("of-n");
  const fill = byId("of-fill");
  const depthEl = byId("of-depth");
  const limitEl = byId("of-limit");
  const resultEl = byId("of-result");
  const status = byId("of-status");
  let v = 0;
  let loop = false;
  let limit = 0;

  function reset() {
    nEl.textContent = formatNumber(nAt(v));
    fill.style.transform = "scaleX(0)";
    fill.classList.remove("bad");
    for (const el of [depthEl, resultEl]) {
      el.textContent = "";
      el.className = "val";
    }
    limitEl.textContent = limit ? formatNumber(limit) : T.overflow.notRun;
    limitEl.className = `val${limit ? "" : " muted"}`;
    status.className = "status";
    status.textContent = T.overflow.write;
    lightCode("sumTo", loop ? "loop" : "rec");
  }

  function run() {
    // Measured once, with the same function shape, on the first run.
    if (!limit) limit = stackLimit();
    const n = nAt(v);
    const res = loop ? sumLoop(n) : sumRecursive(n);
    limitEl.textContent = formatNumber(limit);
    limitEl.className = "val";
    depthEl.textContent = formatNumber(res.depth);
    depthEl.className = `val${res.ok ? "" : " bad"}`;
    resultEl.textContent = res.ok ? formatNumber(res.value) : res.error;
    resultEl.className = `val${res.ok ? "" : " bad"}`;
    fill.style.transform = `scaleX(${Math.min(1, res.depth / limit)})`;
    fill.classList.toggle("bad", !res.ok);
    for (const el of [depthEl, resultEl]) flash(el);
    lightCode("sumTo", loop ? "loop" : res.ok ? "rec" : ["rec", "deep"]);
    status.className = `status ${res.ok ? "ok" : "bad"}`;
    status.innerHTML = res.ok
      ? `${svg("check")}${T.overflow.ok(formatNumber(n), formatNumber(res.value))}${loop ? `. ${T.overflow.loopNote}` : ""}`
      : `${svg("warning")}${esc(res.error)}`;
  }

  slider.addEventListener("valuechange", (e) => {
    v = Number((e as CustomEvent<{ value: number }>).detail.value);
    reset();
  });
  styleEl.addEventListener("valuechange", (e) => {
    loop = segValue(e) === "loop";
    reset();
  });
  byId("of-run").addEventListener("action", run);
  reset();
}
