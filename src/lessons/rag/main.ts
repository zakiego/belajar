import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label, short } from "../../kit/util";
import {
  ANCHORS,
  CHUNKS,
  DIMS,
  DOC,
  GUESSES,
  MAP,
  MIN_SCORE,
  POINTS,
  VECTORS,
  chunk,
  embed,
  isEmpty,
  pickNote,
  project,
  rank,
  retrieve,
  topDim,
  type Hit,
  type Vector,
} from "./docs";
import { copy } from "./copy";

const T = pick(copy);
const X = T.shared;

const OPS = {
  embed: (dur = 1100): PipeNode => ({ op: "embed", icon: "cpu", dur, color: "var(--accent)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const TOP_K = 2;
const SITE = "orbit-bikes.test/help";
const RULES = T.model.rules;

const fixed = (x: number) => x.toFixed(2);
const vecText = (v: Vector, n: number = DIMS.length) => `[${v.slice(0, n).map(fixed).join(", ")}${n < v.length ? ", …" : ""}]`;
const cite = (n: number) => `<span class="cite">[${n}]</span>`;
const noteRow = (h: Hit, extra = "", d = 0) =>
  `<div class="note-row reveal${extra}" style="--d:${d}ms">${cite(h.chunk.n)}<span class="txt">${esc(h.chunk.text)}</span><span class="score">${fixed(h.score)}</span></div>`;

function promptHtml(question: string, hits: Hit[] | null) {
  const lines: string[] = [];
  if (hits) {
    RULES.forEach((r) => lines.push(`<span class="p-sys">${esc(r)}</span>`));
    hits.forEach((h) => lines.push(`<span class="p-note">[${h.chunk.n}] ${esc(h.chunk.text)}</span>`));
    if (!hits.length) lines.push(`<span class="p-sys">${X.noNotes(MIN_SCORE)}</span>`);
  }
  lines.push(`<span class="p-q">${T.model.question}: ${esc(question)}</span>`);
  return `<pre class="prompt">${lines.join("\n")}</pre>`;
}

// What the model says back with notes: the chunk it read, cited, or an honest "don't know".
function grounded(question: string, hits: Hit[]) {
  const pick = pickNote(question, hits);
  return pick
    ? { pick, html: `<p class="answer">${esc(pick.chunk.answer)} <span class="cite">[${pick.chunk.n}]</span></p>` }
    : { pick, html: `<p class="answer">${T.model.dontKnow}</p>` };
}

function questionStep(panel: HTMLElement, value: string, onInput: (v: string) => void, submit: () => void) {
  panel.innerHTML = `<form novalidate><ui-field class="field"><ui-field-label>${X.question}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" name="question" type="text" value="${esc(value)}" placeholder="${T.model.questionPlaceholder}" maxlength="80" autocomplete="off" spellcheck="false" required /></ui-input></ui-field></form>
    <p class="hint">${X.covers}</p>`;
  const form = panel.querySelector("form")!;
  const input = form.querySelector("input")!;
  input.addEventListener("input", () => onInput(input.value));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submit();
  });
}
const validateQuestion = (panel: HTMLElement) => {
  const input = panel.querySelector<HTMLInputElement>("input[name=question]")!;
  input.setCustomValidity(input.value.trim() ? "" : X.writeQuestion);
  return input.reportValidity();
};

/* ---------- 01 Index, then ask ---------- */
{
  const root = byId("flow-ask");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { question: "", hits: [] as Hit[], pick: null as Hit | null };
  const light = (tag: string | null) => {
    lightCode("index", tag);
    lightCode("ask", tag);
  };

  const A = T.ask;
  let r: Runner;
  const steps: Step[] = [
    {
      caption: A.helpPage,
      button: A.splitIt,
      enter() {
        flow.active("app");
        panel.innerHTML = `${label(A.helpLabel, ` <b>${SITE}</b>`)}<p class="doc">${esc(DOC)}</p>`;
      },
    },
    {
      pending: A.splitting,
      caption: A.cutsInto,
      button: A.embedChunks,
      async enter(ctx) {
        light("split");
        flow.active("app");
        const rows = CHUNKS.map((c, i) => `<div class="note-row reveal" style="--d:${i * 120}ms">${cite(c.n)}<span class="txt">${esc(c.text)}</span></div>`);
        panel.innerHTML = `${label(A.nChunks(CHUNKS.length), `<a href="#chunks">${A.howSize}</a>`)}<div class="notes">${rows.join("")}</div>`;
        await ctx.wait(CHUNKS.length * 120 + 600);
      },
    },
    {
      pending: A.embedding,
      caption: A.becomesVector,
      button: A.storeThem,
      async enter(ctx) {
        light("embed");
        flow.active("app");
        const p = pipe([{ k: A.chunkOne, v: esc(CHUNKS[0].text) }, OPS.embed(), { k: A.vector, v: vecText(VECTORS[0], 3) }]);
        const rows = CHUNKS.map((c, i) => `<div class="reveal" style="--d:${p.end + i * 100}ms"><span class="lab">[${c.n}]</span><span class="val">${vecText(VECTORS[i])}</span></div>`);
        panel.innerHTML = `${label(A.embed, `<a href="#search">${A.whatNumbers}</a>`)}${p.html}<div class="compare vectors">${rows.join("")}</div>`;
        await ctx.wait(p.end + CHUNKS.length * 100 + 600);
      },
    },
    {
      pending: A.storing,
      caption: A.goesInto,
      button: A.askQuestion,
      async enter(ctx) {
        light("store");
        flow.active("app");
        panel.innerHTML = `${label(A.vectorDb)}<p class="mono" style="margin:0;color:var(--muted)">${A.saving(CHUNKS.length)}</p>`;
        await flow.move(ctx, "app", "db", A.nVectors(CHUNKS.length), "token");
        flow.active("db");
        const rows = CHUNKS.map((c, i) => `<div class="reveal" style="--d:${i * 80}ms"><span class="lab">[${c.n}]</span><span class="val">${esc(short(c.text, 26))} <span class="dim">${vecText(VECTORS[i], 2)}</span></span></div>`);
        panel.innerHTML = `${label(A.vectorDb, ` <b>${A.textVector}</b>`)}<div class="compare vectors">${rows.join("")}</div>`;
      },
    },
    {
      caption: A.askBot,
      button: A.send,
      validate: () => validateQuestion(panel),
      enter() {
        light(null);
        flow.active("you");
        questionStep(panel, state.question, (v) => (state.question = v), () => r.advance());
      },
    },
    {
      pending: X.searching,
      caption: () => (state.hits.length ? A.closest : A.nothingClose),
      button: A.buildPrompt,
      async enter(ctx) {
        light("search");
        const q = (state.question = state.question.trim());
        flow.active("you");
        panel.innerHTML = `${label(X.question)}<p class="answer">${esc(q)}</p>`;
        await flow.move(ctx, "you", "app", short(q, 18));
        flow.active("app");
        const p = pipe([{ k: A.questionKey, v: esc(q) }, OPS.embed(), { k: A.vector, v: vecText(embed(q), 3) }]);
        panel.innerHTML = `${label(A.embedQuestion)}${p.html}`;
        await ctx.wait(p.end);
        await flow.move(ctx, "app", "db", A.vector, "token");
        flow.active("db");
        state.hits = retrieve(q, TOP_K);
        await flow.move(ctx, "db", "app", A.nChunks(state.hits.length), state.hits.length ? "token" : "bad");
        flow.active("app");
        panel.insertAdjacentHTML(
          "beforeend",
          state.hits.length
            ? `<div class="reveal" style="margin-top:18px">${label(A.closestN(state.hits.length), `<a href="#search">${A.howSearch}</a>`)}<div class="notes">${state.hits.map((h) => noteRow(h, " top")).join("")}</div></div>`
            : `<div class="check-row bad reveal">${svg("x")}${A.noneAbove(MIN_SCORE)}</div>`,
        );
      },
    },
    {
      caption: A.pastes,
      button: A.askModel,
      enter() {
        light("prompt");
        flow.active("app");
        panel.innerHTML = `${label(X.prompt)}${promptHtml(state.question, state.hits)}`;
      },
    },
    {
      pending: X.thinking,
      caption: () => (state.pick ? A.answersFrom(state.pick.chunk.n) : A.notCovered),
      button: X.startOver,
      async enter(ctx) {
        light("answer");
        flow.active("app");
        const out = grounded(state.question, state.hits);
        state.pick = out.pick;
        await flow.move(ctx, "app", "model", "prompt", "token");
        flow.active("model");
        await ctx.wait(500);
        await flow.move(ctx, "model", "app", X.answerPacket, out.pick ? "ok" : "");
        flow.active(["you", "app"]);
        panel.innerHTML = `${label(X.answer)}${out.html}`;
        if (out.pick) panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${A.backedBy(out.pick.chunk.n)}</div>`);
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      flow.node("you").toggleAttribute("data-dim", i < 4);
      flow.node("model").toggleAttribute("data-dim", i < 4);
      if (i === 0) light(null);
    },
  });
  r.go(0);
}

/* ---------- 02 Chunking ---------- */
{
  const slider = byId("size-slider");
  const overlapInput = byId("overlap-input");
  const now = byId("size-now");
  const count = byId("chunk-count");
  const status = byId("chunk-status");
  const list = byId("chunk-list");
  let size = 80;
  let overlap = false;
  let prevCount = 0;

  const C = T.chunks;

  function paint() {
    const cuts = chunk(DOC, size, overlap);
    const topics = cuts.map((c) => [...new Set(c.pieces.map((p) => topDim(embed(p.text))).filter((d) => d !== "none"))]);
    const anyCut = cuts.some((c) => c.cut);
    const anyMixed = topics.some((t) => t.length > 1);
    now.innerHTML = `${size} <small>${C.chars}</small>`;
    count.textContent = C.count(cuts.length);
    if (prevCount && prevCount !== cuts.length) flash(count);
    prevCount = cuts.length;

    list.innerHTML = cuts
      .map((c, i) => {
        const tags = c.cut ? `<span class="tag bad">${C.cut}</span>` : topics[i].length > 1 ? `<span class="tag warn">${C.mixed}</span>` : "";
        const body = c.pieces.map((p) => (p.carried ? `<span class="carried">${esc(p.text)}</span>` : esc(p.text))).join(" ");
        return `<div class="chunk${c.cut ? " cut" : ""}"><div class="chunk-head"><span>#${i + 1}</span><span>${c.text.length} ${C.chars}</span><span class="topics">${topics[i].join(" · ") || C.noTopic}</span>${tags}</div><p>${body}</p></div>`;
      })
      .join("");

    status.className = `status ${anyCut ? "bad" : anyMixed ? "warn" : "ok"}`;
    status.innerHTML = anyCut
      ? `${svg("x")}${C.cutMid}`
      : anyMixed
        ? `${svg("warning")}${C.topicsMixed}`
        : `${svg("check")}${C.oneIdea}`;
    lightCode("split", ["size", ...(overlap ? ["overlap"] : []), ...(anyCut ? ["words"] : [])]);
  }

  slider.addEventListener("valuechange", (e) => {
    size = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  overlapInput.addEventListener("valuechange", (e) => {
    overlap = (e as CustomEvent<{ value: string | null }>).detail.value === "one";
    paint();
  });
  paint();
  lightCode("split", null);
}

/* ---------- 03 Map and search ---------- */
{
  const input = byId("q-input") as HTMLInputElement;
  const kSlider = byId("k-slider");
  const kNow = byId("k-now");
  const vecEl = byId("q-vec");
  const map = byId("map") as unknown as SVGSVGElement;
  const status = byId("search-status");
  const hitsEl = byId("hits");
  let k = TOP_K;
  let lastKey = "";

  // The static part: topic labels around the edge, one dot per chunk.
  map.setAttribute("viewBox", `0 0 ${MAP.w} ${MAP.h}`);
  const labels = ANCHORS.map((a) => {
    const x = MAP.cx + (MAP.rx + 36) * a.ux;
    const y = MAP.cy + (MAP.ry + 26) * a.uy + 4;
    const anchor = Math.abs(a.ux) < 0.1 ? "middle" : a.ux > 0 ? "start" : "end";
    return `<text class="dim-label" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}">${a.dim}</text>`;
  });
  const dots = POINTS.map(
    (p, i) => `<g class="dot" data-n="${i + 1}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})"><circle r="10"/><text y="3.5" text-anchor="middle">${i + 1}</text></g>`,
  );
  map.innerHTML = `${labels.join("")}<g class="links"></g>${dots.join("")}<g class="qdot"><circle class="halo" r="12"/><circle r="5"/></g>`;
  const links = map.querySelector(".links")!;
  const qdot = map.querySelector<SVGGElement>(".qdot")!;

  vecEl.innerHTML = DIMS.map((d) => `<div class="cell"><span class="bar"><i></i></span><span class="v">0.00</span><span class="d">${d}</span></div>`).join("");
  const cells = [...vecEl.querySelectorAll<HTMLElement>(".cell")];

  function paint(changed: "q" | "k" | null) {
    const q = input.value.trim();
    const v = embed(q);
    const empty = !q || isEmpty(v);
    cells.forEach((c, i) => {
      c.querySelector<HTMLElement>("i")!.style.transform = `scaleY(${v[i]})`;
      c.querySelector(".v")!.textContent = fixed(v[i]);
      c.classList.toggle("on", v[i] > 0);
    });

    const ranked = rank(v);
    const top = empty ? [] : ranked.filter((h) => h.score >= MIN_SCORE).slice(0, k);
    const topIds = new Set(top.map((h) => h.chunk.n));
    map.querySelectorAll<SVGGElement>(".dot").forEach((g) => g.classList.toggle("top", topIds.has(Number(g.dataset.n))));

    const qp = project(v);
    qdot.style.transform = `translate(${qp.x.toFixed(1)}px, ${qp.y.toFixed(1)}px)`;
    qdot.classList.toggle("on", !empty);
    const key = empty ? "" : `${qp.x.toFixed(1)},${qp.y.toFixed(1)}|${[...topIds].join(",")}`;
    if (key !== lastKey) {
      links.innerHTML = top
        .map((h) => {
          const p = POINTS[h.chunk.n - 1];
          return `<line x1="${qp.x.toFixed(1)}" y1="${qp.y.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" pathLength="1"/>`;
        })
        .join("");
      lastKey = key;
    }

    const rows = empty ? CHUNKS.map((c) => ({ chunk: c, score: 0 })) : ranked;
    hitsEl.innerHTML = rows
      .map((h) => {
        const cls = topIds.has(h.chunk.n) ? " top" : !empty && h.score < MIN_SCORE ? " low" : "";
        return `<div class="note-row${cls}" data-n="${h.chunk.n}">${cite(h.chunk.n)}<span class="txt">${esc(h.chunk.text)}</span><span class="score">${empty ? "-" : fixed(h.score)}</span><span class="meter"><i style="transform:scaleX(${h.score})"></i></span></div>`;
      })
      .join("");

    status.className = `status${empty ? "" : top.length ? " ok" : " bad"}`;
    status.innerHTML = !q
      ? T.search.write
      : empty
        ? `${svg("x")}${T.search.noKnown}`
        : top.length
          ? `${svg("check")}${T.search.top(top.length)}: ${top.map((h) => `[${h.chunk.n}]`).join(" ")}`
          : `${svg("x")}${T.search.nothingAbove(MIN_SCORE)}`;
    if (!q) lightCode("search", null);
    else if (changed === "k") lightCode("search", ["topk"]);
    else if (changed === "q") lightCode("search", ["embed", "score", "rank", "topk"]);
  }

  const hover = (e: Event, on: boolean) => {
    const row = (e.target as Element).closest<HTMLElement>(".note-row");
    if (row) map.querySelector(`.dot[data-n="${row.dataset.n}"]`)?.classList.toggle("hover", on);
  };
  hitsEl.addEventListener("pointerover", (e) => hover(e, true));
  hitsEl.addEventListener("pointerout", (e) => hover(e, false));
  input.addEventListener("input", () => paint("q"));
  kSlider.addEventListener("valuechange", (e) => {
    k = Number((e as CustomEvent<{ value: number }>).detail.value);
    kNow.textContent = String(k);
    paint("k");
  });
  paint(null);
}

/* ---------- 04 With and without retrieval ---------- */
{
  const root = byId("flow-grounded");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { question: "", guess: "", hits: [] as Hit[], pick: null as Hit | null };
  const light = (tag: string | string[] | null) => lightCode("compare", tag);
  const G = T.grounded;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: G.askSomething,
      button: G.askNoNotes,
      validate: () => validateQuestion(panel),
      enter() {
        light(null);
        flow.active("app");
        questionStep(panel, state.question, (v) => (state.question = v), () => r.advance());
      },
    },
    {
      pending: G.asking,
      caption: G.guesses,
      button: G.askWithNotes,
      async enter(ctx) {
        light("plain");
        const q = (state.question = state.question.trim());
        flow.active("app");
        state.guess = GUESSES[topDim(embed(q))];
        panel.innerHTML = `${label(X.prompt)}${promptHtml(q, null)}`;
        await flow.move(ctx, "app", "model", short(q, 18));
        flow.active("model");
        await ctx.wait(400);
        await flow.move(ctx, "model", "app", X.answerPacket, "bad");
        flow.active("app");
        const truth = pickNote(q, retrieve(q, TOP_K));
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:18px">${label(X.answer)}<p class="answer made-up">${esc(state.guess)}</p></div>
          <div class="check-row bad reveal" style="--d:500ms">${svg("x")}${truth ? G.madeUpSays(esc(short(truth.chunk.text, 60))) : G.madeUpNever}</div>`,
        );
        await ctx.wait(900);
      },
    },
    {
      pending: X.searching,
      caption: () => (state.hits.length ? G.rideAlong : G.noMatch),
      button: G.getAnswer,
      async enter(ctx) {
        light("rag");
        flow.active("app");
        state.hits = retrieve(state.question, TOP_K);
        panel.innerHTML = `${label(X.prompt, `<a href="#search">${G.whereNotes}</a>`)}${promptHtml(state.question, state.hits)}`;
        await flow.move(ctx, "app", "model", G.questionNotes(state.hits.length), "token");
        flow.active("model");
      },
    },
    {
      pending: X.thinking,
      caption: () => (state.pick ? G.citesOne : G.saysDontKnow),
      button: X.startOver,
      async enter(ctx) {
        light("grounded");
        flow.active("model");
        const out = grounded(state.question, state.hits);
        state.pick = out.pick;
        await flow.move(ctx, "model", "app", X.answerPacket, "ok");
        flow.active("app");
        panel.innerHTML = `<div class="versus">
            <div>${label(G.noNotes)}<p class="answer made-up">${esc(state.guess)}</p></div>
            <div class="reveal">${label(G.withNotes)}${out.html}</div>
          </div>
          <div class="check-row ok reveal" style="--d:500ms">${svg("check")}${out.pick ? G.groundedIn(out.pick.chunk.n) : G.noGuess}</div>`;
        await ctx.wait(900);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
