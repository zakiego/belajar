import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { formatNumber, pageLocale, pick } from "../../kit/lang";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { COUNT, FORMULA, GROWTHS, NOTATION, distinct, duration, nAt, run, secondsFor, type Algo, type Growth } from "./ops";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
const sig = new Intl.NumberFormat(pageLocale() === "id" ? "id-ID" : "en-US", { maximumSignificantDigits: 3 });
const FIELD_ATTRS = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" autocomplete="off" autocapitalize="off" spellcheck="false"`;

/* ---------- 01 Count the steps ---------- */
{
  const root = byId("flow-count");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const chips = [...byId("count-shapes").querySelectorAll<HTMLElement>(".bo-shape")];
  const C = T.count;
  const state = { raw: "", n: 8 };
  const light = (tag: string | null) => lightCode("shapes", tag);
  const input = () => panel.querySelector("input");

  // How each shape lays out its dots: columns per row, so n log n reads as n rows of log n.
  const cols = (g: Growth, n: number, k: number) => (g === "on2" ? n : g === "onlogn" ? Math.max(1, Math.ceil(Math.log2(n))) : Math.max(1, k));

  // Lights chips before step i as done (with their count) and chip i as current.
  function chipsAt(i: number) {
    chips.forEach((chip, k) => {
      const g = chip.dataset.g as Growth;
      const done = k < i - 1 || i === steps.length - 1;
      chip.toggleAttribute("data-on", k === i - 1);
      chip.toggleAttribute("data-done", done);
      chip.querySelector(".bo-shape-n")!.textContent = done ? formatNumber(COUNT[g](state.n)) : "";
    });
  }

  const shapeStep = (g: Growth, caption: (k: number) => string, button: string): Step => ({
    pending: C.counting,
    caption: () => caption(COUNT[g](state.n)),
    button,
    async enter(ctx) {
      const n = state.n;
      const k = COUNT[g](n);
      light(g);
      // Dots appear one by one, faster when there are many, so no shape takes over ~2 s.
      const gap = Math.min(90, 1800 / k);
      const dots = Array.from({ length: k }, (_, i) => `<span class="bo-dot" style="--d:${Math.round(i * gap)}ms"></span>`).join("");
      panel.innerHTML = `${label(NOTATION[g], ` <b>n = ${n}</b>`)}<div class="bo-dots" style="--cols:${cols(g, n, k)}">${dots}</div>`;
      await ctx.wait(k * gap + 500);
      panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${C.stepsFor(k)}</div>`);
      const chip = chips[GROWTHS.indexOf(g)];
      chip.querySelector(".bo-shape-n")!.textContent = formatNumber(k);
      chip.toggleAttribute("data-done", true);
    },
  });

  let r: Runner;
  const steps: Step[] = [
    {
      caption: C.pick,
      button: C.start,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        panel.innerHTML = `<ui-field class="field"><ui-field-label>${C.nLabel}</ui-field-label><ui-input><input ${FIELD_ATTRS} type="text" inputmode="numeric" pattern="[2-9]|1[0-6]" value="${esc(state.raw)}" placeholder="8" maxlength="2" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.raw = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    shapeStep("o1", () => C.o1, C.next),
    shapeStep("ologn", C.ologn, C.next),
    shapeStep("on", C.on, C.next),
    shapeStep("onlogn", C.onlogn, C.next),
    shapeStep("on2", C.on2, C.double),
    {
      pending: C.counting,
      caption: () => C.doubled(state.n * 2),
      button: C.startOver,
      async enter(ctx) {
        const n = state.n;
        light(null);
        const rows = GROWTHS.map((g, k) => {
          const a = FORMULA[g](n);
          const b = FORMULA[g](2 * n);
          const x = a ? b / a : 1;
          return `<div class="bo-double-row reveal" style="--d:${k * 220}ms"><span class="lab">${NOTATION[g]}</span><span>${formatNumber(a)}</span><span>${formatNumber(b)}</span><span class="bo-x${x >= 4 ? " bad" : ""}">${C.times}${sig.format(x)}</span></div>`;
        }).join("");
        panel.innerHTML = `${label(`n = ${n} → ${2 * n}`)}<div class="bo-double"><div class="bo-double-row bo-head"><span></span><span>n = ${n}</span><span>n = ${2 * n}</span><span>${C.growth}</span></div>${rows}</div>`;
        await ctx.wait(GROWTHS.length * 220 + 400);
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      if (i === 1) state.n = Number(state.raw.trim());
      chipsAt(i);
    },
  });
  r.go(0);
}

/* ---------- 02 Slide n up ---------- */
{
  const slider = byId("grow-slider");
  const nEl = byId("grow-n");
  const status = byId("grow-status");
  const rows = [...byId("grow-rows").querySelectorAll<HTMLElement>(".bo-row")];
  // log10 of the most steps on the scale: n² at a million is 10^12
  const TOP = 12;
  let v = 5;

  const timeText = (seconds: number) => {
    const d = duration(seconds);
    const value = d.value < 10 ? Math.round(d.value * 10) / 10 : Math.round(d.value);
    return `≈ ${formatNumber(value)} ${d.unit}`;
  };

  function paint() {
    const n = nAt(v);
    nEl.textContent = formatNumber(n);
    const slow: Growth[] = [];
    for (const row of rows) {
      const g = row.dataset.g as Growth;
      const steps = FORMULA[g](n);
      const seconds = secondsFor(steps);
      if (seconds > 1) slow.push(g);
      row.querySelector<HTMLElement>(".bo-fill")!.style.transform = `scaleX(${Math.log10(steps + 1) / TOP})`;
      row.querySelector(".bo-row-steps")!.textContent = formatNumber(steps);
      row.querySelector(".bo-row-time")!.textContent = timeText(seconds);
      row.toggleAttribute("data-slow", seconds > 1);
    }
    const worst = slow.at(-1);
    status.className = `status ${worst ? "bad" : "ok"}`;
    status.innerHTML = worst ? `${svg("timer")}${T.grow.tooSlow(NOTATION[worst])}` : `${svg("zap")}${T.grow.allFast}`;
    lightCode("estimate", slow.length ? slow : null);
  }

  slider.addEventListener("valuechange", (e) => {
    v = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}

/* ---------- 03 Measure real code ---------- */
{
  const algoEl = byId("measure-algo");
  const slider = byId("measure-slider");
  const nEl = byId("measure-n");
  const table = byId("measure-table");
  const n1El = byId("measure-n1");
  const n2El = byId("measure-n2");
  const status = byId("measure-status");
  const cell = (name: string) => table.querySelector<HTMLElement>(`[data-cell="${name}"]`)!;
  let algo: Algo = "pairs";
  let n = 10;

  function paint() {
    nEl.textContent = formatNumber(n);
    n1El.textContent = `n = ${formatNumber(n)}`;
    n2El.textContent = `n = ${formatNumber(2 * n)}`;
    [n, 2 * n].forEach((size, k) => {
      const steps = run(algo, distinct(size));
      cell(`steps-${k + 1}`).textContent = formatNumber(steps);
      cell(`n-${k + 1}`).textContent = sig.format(steps / size);
      cell(`n2-${k + 1}`).textContent = sig.format(steps / (size * size));
    });
    // the row that holds steady is the one that names the class
    const flat = algo === "pairs" ? "n2" : "n";
    for (const name of ["n", "n2"]) for (const k of [1, 2]) cell(`${name}-${k}`).classList.toggle("bo-flat", name === flat);
    status.className = "status ok";
    status.innerHTML = `${svg("gauge")}${T.measure[algo]}`;
    lightCode("measure", algo);
  }

  algoEl.addEventListener("valuechange", (e) => {
    algo = (segValue(e) ?? algo) as Algo;
    paint();
    table.querySelectorAll(".val").forEach((el) => flash(el));
  });
  slider.addEventListener("valuechange", (e) => {
    n = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}
