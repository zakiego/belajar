import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, label } from "../../kit/util";
import { MAX_TOKENS, NEXT, PROMPT, START, drawIndex, random, shape, softmax, toyNext, type Cand } from "./sampling";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const pct = (p: number) => (p >= 0.995 ? "100%" : p > 0 && p < 0.001 ? "<0.1%" : `${(p * 100).toFixed(1)}%`);
const tokenHtml = (t: string) => esc(t).replace(/^ /, '<span class="sp">·</span>');
const logits = NEXT.map((c) => c.logit);

// One row per candidate: token, bar, value, and an optional tag. Built once, then updated in place
// so the bars glide from one distribution to the next.
function bars(box: HTMLElement, cands: Cand[]) {
  box.innerHTML = cands
    .map(
      (c, i) =>
        `<div class="smp-row" data-i="${i}"><span class="smp-tok">${tokenHtml(c.token)}</span><span class="smp-track"><i></i></span><span class="smp-val"></span><span class="smp-tag"></span></div>`,
    )
    .join("");
  const rows = [...box.querySelectorAll<HTMLElement>(".smp-row")];
  return {
    rows,
    set(values: number[], tags: (string | null)[] = [], picked: number | null = null) {
      rows.forEach((row, i) => {
        row.querySelector<HTMLElement>("i")!.style.transform = `scaleX(${values[i]})`;
        row.querySelector(".smp-val")!.textContent = pct(values[i]);
        row.querySelector(".smp-tag")!.textContent = tags[i] ?? "";
        row.classList.toggle("cut", !!tags[i]);
        row.classList.toggle("picked", picked === i);
      });
    },
  };
}

/* ---------- 01 From scores to one token ---------- */
{
  const root = byId("walk-flow");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const t07 = softmax(logits, 0.7);
  const nucleus = shape(logits, 0.7, NEXT.length, 0.9);
  const keptCount = nucleus.cut.filter((c) => c === "kept").length;
  let r = 0;
  let picked = 0;

  const light = (soft: string | null, sample: string | string[] | null) => {
    lightCode("softmax", soft);
    lightCode("walk-sample", sample);
  };
  const promptLine = (extra = "") => `${label(T.walk.prompt)}<p class="smp-prompt">${esc(PROMPT)}${extra}<span class="smp-caret"></span></p>`;

  // Logits can be negative, so they get a diverging bar around a zero line.
  const LO = -2;
  const HI = 5;
  const zero = (-LO / (HI - LO)) * 100;
  const logitRows = () =>
    `<div class="smp-bars">${NEXT.map((c, i) => {
      const w = (Math.abs(c.logit) / (HI - LO)) * 100;
      const left = c.logit < 0 ? zero - w : zero;
      return `<div class="smp-row reveal" style="--d:${i * 90}ms"><span class="smp-tok">${tokenHtml(c.token)}</span><span class="smp-track logit"><b style="left:${zero}%"></b><i class="${c.logit < 0 ? "neg" : ""}" style="left:${left}%;width:${w}%"></i></span><span class="smp-val">${c.logit.toFixed(1)}</span><span class="smp-tag"></span></div>`;
    }).join("")}</div>`;

  // Draw bars at `from`, then let them glide to `to`.
  async function glide(ctx: Ctx, title: string, from: number[], to: number[], tags: (string | null)[] = []) {
    panel.innerHTML = `${label(title)}<div class="smp-bars"></div>`;
    const b = bars(panel.querySelector<HTMLElement>(".smp-bars")!, NEXT);
    b.set(from);
    await ctx.wait(80);
    b.set(to, tags);
    await ctx.wait(900);
    return b;
  }

  const steps: Step[] = [
    {
      caption: T.walk.reads,
      button: T.walk.run,
      enter() {
        light(null, null);
        flow.active("text");
        panel.innerHTML = promptLine();
      },
    },
    {
      pending: T.walk.scoring,
      caption: T.walk.scored,
      button: T.walk.softmaxBtn,
      async enter(ctx) {
        light(null, null);
        flow.active("text");
        panel.innerHTML = promptLine();
        await flow.move(ctx, "text", "model", PROMPT);
        flow.active("model");
        panel.innerHTML = `${label(T.walk.logits)}${logitRows()}`;
        await ctx.wait(1100);
      },
    },
    {
      pending: T.walk.softmaxing,
      caption: T.walk.softmaxed,
      button: T.walk.tempBtn,
      async enter(ctx) {
        light("softmax", null);
        flow.active("model");
        panel.innerHTML = `${label(T.walk.logits)}${logitRows()}`;
        await flow.move(ctx, "model", "sampler", T.walk.logitsPacket, "token");
        flow.active("sampler");
        await glide(ctx, T.walk.probs, NEXT.map(() => 0), softmax(logits, 1));
      },
    },
    {
      pending: T.walk.softmaxing,
      caption: T.walk.tempDone,
      button: T.walk.toppBtn,
      async enter(ctx) {
        light("softmax", "temp");
        flow.active("sampler");
        await glide(ctx, T.walk.tempLabel, softmax(logits, 1), t07);
      },
    },
    {
      pending: T.walk.softmaxing,
      caption: T.walk.toppDone(keptCount),
      button: T.walk.drawBtn,
      async enter(ctx) {
        light(null, "topp");
        flow.active("sampler");
        const tags = nucleus.cut.map((c) => (c === "kept" ? null : T.walk.cutTopp));
        const b = await glide(ctx, T.walk.topp, t07, t07, tags);
        await ctx.wait(300);
        b.set(nucleus.final, tags);
        await ctx.wait(800);
      },
    },
    {
      pending: T.walk.drawing,
      caption: () => T.walk.drew(r.toFixed(2), NEXT[picked].token),
      button: T.walk.startOver,
      async enter(ctx) {
        light(null, "draw");
        flow.active("sampler");
        r = random();
        picked = drawIndex(nucleus.final, r);
        const segs = NEXT.map((c, i) => ({ c, i, p: nucleus.final[i] })).filter((s) => s.p > 0);
        panel.innerHTML = `${label(T.walk.strip(r.toFixed(2)))}
          <div class="smp-strip">${segs
            .map((s) => `<span class="smp-seg" data-i="${s.i}" style="flex:${s.p} 1 0">${s.p >= 0.1 ? tokenHtml(s.c.token) : ""}</span>`)
            .join("")}<span class="smp-marker" aria-hidden="true"></span></div>
          <div class="smp-scale" aria-hidden="true"><span>0</span><span>0.5</span><span>1</span></div>`;
        const marker = panel.querySelector<HTMLElement>(".smp-marker")!;
        await ctx.animate(marker, [{ transform: "translateX(0)" }, { transform: `translateX(${r * 100}%)` }], {
          duration: 1400,
          easing: "cubic-bezier(0.37, 0, 0.63, 1)",
          fill: "forwards",
        });
        panel.querySelector(`.smp-seg[data-i="${picked}"]`)!.classList.add("hit");
        await ctx.wait(500);
        await flow.move(ctx, "sampler", "text", NEXT[picked].token.trim(), "ok");
        flow.active("text");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:22px">${label(T.walk.output)}<p class="smp-prompt">${esc(PROMPT)}<span class="new">${esc(NEXT[picked].token)}</span><span class="smp-caret"></span></p></div>`,
        );
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Turn the knobs ---------- */
{
  const status = byId("knob-status");
  const draws = byId("knob-draws");
  const b = bars(byId("knob-bars"), NEXT);
  const knob = { temp: 1, topk: 10, topp: 1 };
  let shaped = shape(logits, knob.temp, knob.topk, knob.topp);

  function paint() {
    shaped = shape(logits, knob.temp, knob.topk, knob.topp);
    byId("temp-now").textContent = knob.temp.toFixed(1);
    byId("topk-now").textContent = String(knob.topk);
    byId("topp-now").textContent = knob.topp.toFixed(2);
    const tags = shaped.cut.map((c) => (c === "topk" ? T.knobs.cutTopk : c === "topp" ? T.knobs.cutTopp : null));
    b.set(shaped.final, tags);

    const kept = shaped.final.filter((p) => p > 0).length;
    const top = shaped.final.indexOf(Math.max(...shaped.final));
    if (kept === 1) {
      status.className = "status smp-warn";
      status.innerHTML = `${svg("arrow")}${T.knobs.greedy(NEXT[top].token.trim())}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("dice")}${T.knobs.many(kept, Math.round(shaped.final[top] * 100))}`;
    }
    draws.innerHTML = `<span class="smp-hint">${T.knobs.pressDraw}</span>`;

    const tagsLit = knob.temp === 0 ? ["greedy"] : ["temp", "draw"];
    if (knob.temp > 0 && knob.topk < NEXT.length) tagsLit.push("topk");
    if (knob.temp > 0 && knob.topp < 1) tagsLit.push("topp");
    lightCode("sample", tagsLit);
  }

  for (const k of ["temp", "topk", "topp"] as const) {
    byId(`${k}-slider`).addEventListener("valuechange", (e) => {
      knob[k] = Number((e as CustomEvent<{ value: number }>).detail.value);
      paint();
    });
  }
  byId("knob-draw").addEventListener("action", () => {
    const picks = Array.from({ length: 20 }, () => drawIndex(shaped.final, random()));
    const tally = new Map<number, number>();
    picks.forEach((i) => tally.set(i, (tally.get(i) ?? 0) + 1));
    const summary = [...tally]
      .sort((a, b) => b[1] - a[1])
      .map(([i, n]) => T.knobs.tally(NEXT[i].token.trim(), n))
      .join(" · ");
    draws.innerHTML = `${picks.map((i, k) => `<span class="smp-draw reveal" style="--d:${k * 40}ms">${esc(NEXT[i].token.trim())}</span>`).join("")}<span class="smp-tally reveal" style="--d:900ms">${esc(summary)}</span>`;
  });
  paint();
}

/* ---------- 03 One token at a time ---------- */
{
  const textEl = byId("grow-text");
  const lastEl = byId("grow-last");
  const box = byId("grow-bars");
  const status = byId("grow-status");
  const nextBtn = byId("grow-next");
  let temp = 0.7;
  let tokens = [...START];
  let picked: number | null = null;
  let context = tokens.at(-1)!;

  const ended = () => tokens.at(-1) === "." || tokens.length >= MAX_TOKENS;

  function paint() {
    textEl.innerHTML = tokens.map((t, i) => (i === tokens.length - 1 && tokens.length > START.length ? `<span class="new">${esc(t)}</span>` : esc(t))).join("") + (ended() ? "" : '<span class="smp-caret"></span>');
    const cands = toyNext(context);
    lastEl.textContent = `"${context}"`;
    const b = bars(box, cands);
    b.set(softmax(cands.map((c) => c.logit), temp), [], picked);
    if (picked !== null) b.rows[picked].querySelector(".smp-tag")!.textContent = T.grow.picked;

    nextBtn.toggleAttribute("disabled", ended());
    if (ended()) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${tokens.at(-1) === "." ? T.grow.done : T.grow.tooLong}. ${temp === 0 ? T.grow.greedySame : T.grow.random}`;
    } else {
      status.className = "status";
      status.textContent = T.grow.press;
    }
  }

  function reset() {
    tokens = [...START];
    context = tokens.at(-1)!;
    picked = null;
    lightCode("generate", null);
    paint();
  }

  nextBtn.addEventListener("action", () => {
    if (ended()) return;
    context = tokens.at(-1)!;
    const cands = toyNext(context);
    picked = drawIndex(softmax(cands.map((c) => c.logit), temp), random());
    tokens.push(cands[picked].token);
    lightCode("generate", cands[picked].token === "." ? ["model", "sample", "append", "stop"] : ["model", "sample", "append"]);
    paint();
  });
  byId("grow-reset").addEventListener("action", reset);
  byId("grow-temp").addEventListener("valuechange", (e) => {
    temp = Number((e as CustomEvent<{ value: string | null }>).detail.value ?? temp);
    // Show what the next pick will draw from at the new temperature.
    if (!ended()) {
      context = tokens.at(-1)!;
      picked = null;
    }
    paint();
  });
  reset();
}
