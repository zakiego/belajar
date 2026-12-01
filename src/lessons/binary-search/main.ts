import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg, type IconName } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label, reducedMotion } from "../../kit/util";
import {
  SHUFFLED,
  SORTED,
  binaryCompares,
  binarySearch,
  linearCompares,
  sizeAt,
  targetFor,
  worstBinary,
  type Probe,
  type Search,
  type Where,
} from "./search";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, reducedMotion() ? 0 : ms));
const FIELD_ATTRS = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" autocomplete="off" autocapitalize="off" spellcheck="false"`;
const checkRow = (ok: boolean, text: string, icon: IconName = ok ? "check" : "x", cls = "") =>
  `<div class="check-row ${ok ? "ok" : "bad"} ${cls} reveal">${svg(icon)}<span>${text}</span></div>`;

// One cell per array slot: the value on top, the index under it.
const cellsHtml = (arr: readonly number[]) =>
  arr.map((v, i) => `<span class="bs-cell" data-i="${i}"><span class="bs-v">${v}</span><span class="bs-i">${i}</span></span>`).join("");

type CellMarks = { lo?: number; hi?: number; mid?: number | null; hit?: number | null };

// Dims everything outside lo..hi, rings mid, greens a hit.
function markCells(root: HTMLElement, m: CellMarks) {
  root.querySelectorAll<HTMLElement>(".bs-cell").forEach((cell) => {
    const i = Number(cell.dataset.i);
    cell.toggleAttribute("data-out", m.lo !== undefined && m.hi !== undefined && (i < m.lo || i > m.hi));
    cell.toggleAttribute("data-mid", i === m.mid);
    cell.toggleAttribute("data-hit", i === m.hit);
  });
}

// One probe as a line of math: "arr[7] = 35 < 57 → lo = 8".
function probeText(p: Probe, target: number) {
  const head = `arr[${p.mid}] = ${p.value}`;
  if (p.go === "found") return `${head} === ${target}`;
  if (p.go === "right") return `${head} &lt; ${target} → lo = ${p.mid + 1}`;
  return `${head} &gt; ${target} → hi = ${p.mid - 1}`;
}

/* ---------- 01 Halve the array ---------- */
{
  const root = byId("flow-walk");
  const arrayEl = byId("walk-array");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const W = T.walk;
  const state = { raw: "", target: 0, search: { probes: [], index: -1 } as Search };
  const light = (tag: string | string[] | null) => lightCode("binary", tag);
  const input = () => panel.querySelector("input");
  arrayEl.innerHTML = cellsHtml(SORTED);

  const rangeHtml = (lo: number, hi: number) => label(W.range, ` <b>lo = ${lo}, hi = ${hi}</b> <span class="bs-left">${W.left(hi - lo + 1)}</span>`);

  const probeStep = (k: number): Step => ({
    pending: W.checking,
    caption: () => {
      const p = state.search.probes[k];
      return p.go === "found" ? W.found(p.value, p.mid) : p.go === "right" ? W.goRight(p.value, state.target) : W.goLeft(p.value, state.target);
    },
    button: () => (k < state.search.probes.length - 1 ? W.nextProbe : W.done),
    async enter(ctx) {
      const p = state.search.probes[k];
      const last = k === state.search.probes.length - 1;
      light(k === 0 ? ["init", "loop"] : "loop");
      markCells(arrayEl, { lo: p.lo, hi: p.hi });
      panel.innerHTML = rangeHtml(p.lo, p.hi);
      await ctx.wait(600);
      markCells(arrayEl, { lo: p.lo, hi: p.hi, mid: p.mid });
      await ctx.wait(500);
      light(p.go);
      panel.insertAdjacentHTML("beforeend", checkRow(p.go === "found", probeText(p, state.target), p.go === "found" ? "check" : "arrow", "bs-math"));
      await ctx.wait(700);
      if (p.go === "found") {
        markCells(arrayEl, { lo: p.lo, hi: p.hi, hit: p.mid });
        return;
      }
      const lo = p.go === "right" ? p.mid + 1 : p.lo;
      const hi = p.go === "left" ? p.mid - 1 : p.hi;
      markCells(arrayEl, { lo, hi, mid: null });
      if (last) {
        light("missing");
        panel.insertAdjacentHTML("beforeend", checkRow(false, W.empty));
      }
    },
  });

  const summary: Step = {
    pending: W.counting,
    caption: () => {
      const n = state.search.probes.length;
      return state.search.index >= 0 ? W.summaryFound(n, state.search.index + 1) : W.summaryMissing(n);
    },
    button: W.startOver,
    async enter(ctx) {
      const { probes, index } = state.search;
      light(index >= 0 ? "found" : "missing");
      markCells(arrayEl, index >= 0 ? { hit: index } : { lo: 0, hi: -1 });
      const lin = index >= 0 ? index + 1 : SORTED.length;
      panel.innerHTML = `${label(W.tally)}<div class="compare reveal" style="margin-top:0">
        <div><span class="lab">${W.binaryLab}</span><span class="val">${W.probesN(probes.length)}</span></div>
        <div><span class="lab">${W.linearLab}</span><span class="val">${W.readsN(lin)}</span></div>
      </div>`;
      await ctx.wait(300);
    },
  };

  // The probe count depends on the number, so Next on the first step rebuilds the list
  // in place. The runner reads `steps` live, so the counter and the last step follow.
  const steps: Step[] = [];
  const plan = () => {
    state.target = Number(state.raw.trim());
    state.search = binarySearch(SORTED, state.target);
    steps.length = 1;
    state.search.probes.forEach((_, k) => steps.push(probeStep(k)));
    steps.push(summary);
  };

  let r: Runner;
  steps.push({
    caption: W.pick,
    button: W.start,
    validate: () => {
      if (!input()!.reportValidity()) return false;
      plan();
      return true;
    },
    enter() {
      light(null);
      markCells(arrayEl, {});
      panel.innerHTML = `<ui-field class="field"><ui-field-label>${W.number}</ui-field-label><ui-input><input ${FIELD_ATTRS} type="text" inputmode="numeric" pattern="[0-9]{1,3}" value="${esc(state.raw)}" placeholder="57" maxlength="3" required /></ui-input></ui-field>`;
      const el = input()!;
      el.addEventListener("input", () => (state.raw = el.value));
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        r.advance();
      });
    },
  });
  // Placeholder tail until a number is picked: 16 cells need at most 5 probes, plus the tally.
  for (let k = 0; k < 6; k++) steps.push(summary);
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Grow the array ---------- */
{
  const slider = byId("race-slider");
  const whereEl = byId("race-where");
  const nEl = byId("race-n");
  const linEl = byId("race-lin");
  const binEl = byId("race-bin");
  const linBar = byId("race-lin-bar");
  const binBar = byId("race-bin-bar");
  const status = byId("race-status");
  const worstEl = byId("race-worst");
  let v = 0;
  let where: Where = "last";

  function paint() {
    const n = sizeAt(v);
    const t = targetFor(n, where);
    const lin = linearCompares(n, t);
    const bin = binaryCompares(n, t);
    const max = Math.max(lin, bin);
    nEl.textContent = formatNumber(n);
    linEl.textContent = T.race.compares(formatNumber(lin));
    binEl.textContent = T.race.compares(formatNumber(bin));
    linBar.style.transform = `scaleX(${Math.max(lin / max, 0.006)})`;
    binBar.style.transform = `scaleX(${Math.max(bin / max, 0.006)})`;
    let text: string;
    let ok = true;
    if (bin < lin) {
      const x = lin / bin;
      text = `${svg("zap")}${T.race.fewer(formatNumber(x >= 10 ? Math.round(x) : Math.round(x * 10) / 10))}`;
    } else if (bin > lin) {
      ok = false;
      text = `${svg("warning")}${T.race.linearWins}`;
    } else {
      text = `${svg("check")}${T.race.tie}`;
    }
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = text;
    worstEl.textContent = T.race.worstAt(formatNumber(n), worstBinary(n));
    lightCode("linear", where === "missing" ? ["linear", "lmiss"] : "linear");
    lightCode("race-binary", where === "missing" ? ["loop", "missing"] : ["loop", "found"]);
  }

  slider.addEventListener("valuechange", (e) => {
    v = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  whereEl.addEventListener("valuechange", (e) => {
    where = (segValue(e) ?? where) as Where;
    paint();
    flash(linEl);
    flash(binEl);
  });
  paint();
}

/* ---------- 03 Unsorted data ---------- */
{
  const orderEl = byId("sorted-order");
  const input = byId("sorted-input") as HTMLInputElement;
  const arrayEl = byId("sorted-array");
  const probesEl = byId("sorted-probes");
  const truthEl = byId("sorted-truth");
  const status = byId("sorted-status");
  let arr: readonly number[] = SORTED;
  let run = 0;

  function reset() {
    run++;
    arrayEl.innerHTML = cellsHtml(arr);
    probesEl.innerHTML = "";
    truthEl.textContent = T.sorted.notRun;
    truthEl.className = "val muted";
    status.className = "status";
    status.textContent = T.sorted.write;
    lightCode("assumes", null);
  }

  async function search() {
    if (!input.reportValidity()) return;
    reset();
    const id = run;
    const target = Number(input.value.trim());
    const res = binarySearch(arr, target);
    status.textContent = "";
    lightCode("assumes", "probe");
    for (const p of res.probes) {
      markCells(arrayEl, { lo: p.lo, hi: p.hi, mid: p.mid });
      probesEl.insertAdjacentHTML("beforeend", checkRow(p.go === "found", probeText(p, target), p.go === "found" ? "check" : "arrow", "bs-math"));
      await pause(900);
      if (id !== run) return;
    }
    const truth = arr.indexOf(target);
    const last = res.probes.at(-1)!;
    if (res.index >= 0) {
      lightCode("assumes", ["probe", "found"]);
      markCells(arrayEl, { lo: last.lo, hi: last.hi, hit: res.index });
    } else {
      lightCode("assumes", ["probe", "missing"]);
      markCells(arrayEl, { lo: 0, hi: -1, hit: truth >= 0 ? truth : null });
    }
    truthEl.className = "val";
    truthEl.textContent = truth >= 0 ? T.sorted.yesAt(truth) : T.sorted.no;
    flash(truthEl);
    const wrong = res.index < 0 && truth >= 0;
    status.className = `status ${wrong ? "bad" : "ok"}`;
    status.innerHTML =
      res.index >= 0
        ? `${svg("check")}${T.sorted.hit(target, res.index, res.probes.length)}`
        : wrong
          ? `${svg("warning")}${T.sorted.wrong(target, truth)}`
          : `${svg("check")}${T.sorted.miss(res.probes.length)} · ${T.sorted.absent}`;
  }

  orderEl.addEventListener("valuechange", (e) => {
    arr = segValue(e) === "shuffled" ? SHUFFLED : SORTED;
    reset();
  });
  input.addEventListener("input", reset);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    search();
  });
  byId("sorted-go").addEventListener("action", search);
  reset();
}
