import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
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

const OPS = {
  embed: (dur = 1100): PipeNode => ({ op: "embed", icon: "cpu", dur, color: "var(--accent)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const TOP_K = 2;
const SITE = "orbit-bikes.test/help";
const RULES = ["Answer only from these notes and cite them like [1].", "If the notes don't say, say you don't know."];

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
    if (!hits.length) lines.push(`<span class="p-sys">(no notes scored above ${MIN_SCORE})</span>`);
  }
  lines.push(`<span class="p-q">Question: ${esc(question)}</span>`);
  return `<pre class="prompt">${lines.join("\n")}</pre>`;
}

// What the model says back with notes: the chunk it read, cited, or an honest "don't know".
function grounded(question: string, hits: Hit[]) {
  const pick = pickNote(question, hits);
  return pick
    ? { pick, html: `<p class="answer">${esc(pick.chunk.answer)} <span class="cite">[${pick.chunk.n}]</span></p>` }
    : { pick, html: `<p class="answer">The notes don't say, so I don't know. The support chat can help</p>` };
}

function questionStep(panel: HTMLElement, value: string, onInput: (v: string) => void, submit: () => void) {
  panel.innerHTML = `<form novalidate><ui-field class="field"><ui-field-label>Question</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" name="question" type="text" value="${esc(value)}" placeholder="How long do I have to return a bike?" maxlength="80" autocomplete="off" spellcheck="false" required /></ui-input></ui-field></form>
    <p class="hint">The page covers returns, refunds, shipping, the battery, the warranty and support</p>`;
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
  input.setCustomValidity(input.value.trim() ? "" : "Write a question");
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

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "This is the shop's help page. The bot will answer from it",
      button: "Split it into chunks",
      enter() {
        flow.active("app");
        panel.innerHTML = `${label("Help page", ` <b>${SITE}</b>`)}<p class="doc">${esc(DOC)}</p>`;
      },
    },
    {
      pending: "Splitting…",
      caption: "The app cuts it into chunks, one idea each",
      button: "Embed the chunks",
      async enter(ctx) {
        light("split");
        flow.active("app");
        const rows = CHUNKS.map((c, i) => `<div class="note-row reveal" style="--d:${i * 120}ms">${cite(c.n)}<span class="txt">${esc(c.text)}</span></div>`);
        panel.innerHTML = `${label(`${CHUNKS.length} chunks`, `<a href="#chunks">How to pick a size ↓</a>`)}<div class="notes">${rows.join("")}</div>`;
        await ctx.wait(CHUNKS.length * 120 + 600);
      },
    },
    {
      pending: "Embedding…",
      caption: "Each chunk becomes a vector: six numbers for what it's about",
      button: "Store them",
      async enter(ctx) {
        light("embed");
        flow.active("app");
        const p = pipe([{ k: "chunk 1", v: esc(CHUNKS[0].text) }, OPS.embed(), { k: "vector", v: vecText(VECTORS[0], 3) }]);
        const rows = CHUNKS.map((c, i) => `<div class="reveal" style="--d:${p.end + i * 100}ms"><span class="lab">[${c.n}]</span><span class="val">${vecText(VECTORS[i])}</span></div>`);
        panel.innerHTML = `${label("Embed", `<a href="#search">What the numbers mean ↓</a>`)}${p.html}<div class="compare vectors">${rows.join("")}</div>`;
        await ctx.wait(p.end + CHUNKS.length * 100 + 600);
      },
    },
    {
      pending: "Storing…",
      caption: "They go into a vector database. This happens once, before anyone asks",
      button: "Ask a question",
      async enter(ctx) {
        light("store");
        flow.active("app");
        panel.innerHTML = `${label("Vector DB")}<p class="mono" style="margin:0;color:var(--muted)">Saving ${CHUNKS.length} rows…</p>`;
        await flow.move(ctx, "app", "db", `${CHUNKS.length} vectors`, "token");
        flow.active("db");
        const rows = CHUNKS.map((c, i) => `<div class="reveal" style="--d:${i * 80}ms"><span class="lab">[${c.n}]</span><span class="val">${esc(short(c.text, 26))} <span class="dim">${vecText(VECTORS[i], 2)}</span></span></div>`);
        panel.innerHTML = `${label("Vector DB", ` <b>text + vector</b>`)}<div class="compare vectors">${rows.join("")}</div>`;
      },
    },
    {
      caption: "Now ask the bot something",
      button: "Send",
      validate: () => validateQuestion(panel),
      enter() {
        light(null);
        flow.active("you");
        questionStep(panel, state.question, (v) => (state.question = v), () => r.advance());
      },
    },
    {
      pending: "Searching…",
      caption: () => (state.hits.length ? "The question becomes a vector too, and the database returns the closest chunks" : "Nothing in the page is close to that question"),
      button: "Build the prompt",
      async enter(ctx) {
        light("search");
        const q = (state.question = state.question.trim());
        flow.active("you");
        panel.innerHTML = `${label("Question")}<p class="answer">${esc(q)}</p>`;
        await flow.move(ctx, "you", "app", short(q, 18));
        flow.active("app");
        const p = pipe([{ k: "question", v: esc(q) }, OPS.embed(), { k: "vector", v: vecText(embed(q), 3) }]);
        panel.innerHTML = `${label("Embed the question")}${p.html}`;
        await ctx.wait(p.end);
        await flow.move(ctx, "app", "db", "vector", "token");
        flow.active("db");
        state.hits = retrieve(q, TOP_K);
        await flow.move(ctx, "db", "app", `${state.hits.length} chunks`, state.hits.length ? "token" : "bad");
        flow.active("app");
        panel.insertAdjacentHTML(
          "beforeend",
          state.hits.length
            ? `<div class="reveal" style="margin-top:18px">${label(`Closest ${state.hits.length}`, `<a href="#search">How search works ↓</a>`)}<div class="notes">${state.hits.map((h) => noteRow(h, " top")).join("")}</div></div>`
            : `<div class="check-row bad reveal">${svg("x")}No chunk scores above ${MIN_SCORE}</div>`,
        );
      },
    },
    {
      caption: "The app pastes the chunks into the prompt, above the question",
      button: "Ask the model",
      enter() {
        light("prompt");
        flow.active("app");
        panel.innerHTML = `${label("Prompt")}${promptHtml(state.question, state.hits)}`;
      },
    },
    {
      pending: "Thinking…",
      caption: () => (state.pick ? `The model answers from chunk ${state.pick.chunk.n} and says so` : "The notes don't cover it, so the model says it doesn't know"),
      button: "Start over",
      async enter(ctx) {
        light("answer");
        flow.active("app");
        const out = grounded(state.question, state.hits);
        state.pick = out.pick;
        await flow.move(ctx, "app", "model", "prompt", "token");
        flow.active("model");
        await ctx.wait(500);
        await flow.move(ctx, "model", "app", "answer", out.pick ? "ok" : "");
        flow.active(["you", "app"]);
        panel.innerHTML = `${label("Answer")}${out.html}`;
        if (out.pick) panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}Backed by chunk ${out.pick.chunk.n}, so you can check it</div>`);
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

  function paint() {
    const cuts = chunk(DOC, size, overlap);
    const topics = cuts.map((c) => [...new Set(c.pieces.map((p) => topDim(embed(p.text))).filter((d) => d !== "none"))]);
    const anyCut = cuts.some((c) => c.cut);
    const anyMixed = topics.some((t) => t.length > 1);
    now.innerHTML = `${size} <small>chars</small>`;
    count.textContent = `${cuts.length} chunks`;
    if (prevCount && prevCount !== cuts.length) flash(count);
    prevCount = cuts.length;

    list.innerHTML = cuts
      .map((c, i) => {
        const tags = c.cut ? `<span class="tag bad">cut</span>` : topics[i].length > 1 ? `<span class="tag warn">mixed</span>` : "";
        const body = c.pieces.map((p) => (p.carried ? `<span class="carried">${esc(p.text)}</span>` : esc(p.text))).join(" ");
        return `<div class="chunk${c.cut ? " cut" : ""}"><div class="chunk-head"><span>#${i + 1}</span><span>${c.text.length} chars</span><span class="topics">${topics[i].join(" · ") || "no topic"}</span>${tags}</div><p>${body}</p></div>`;
      })
      .join("");

    status.className = `status ${anyCut ? "bad" : anyMixed ? "warn" : "ok"}`;
    status.innerHTML = anyCut
      ? `${svg("x")}Cut mid-sentence, so a piece loses its meaning`
      : anyMixed
        ? `${svg("warning")}Topics mixed, so a match drags in extra text`
        : `${svg("check")}One idea per chunk, easy to match`;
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
        return `<div class="note-row${cls}" data-n="${h.chunk.n}">${cite(h.chunk.n)}<span class="txt">${esc(h.chunk.text)}</span><span class="score">${empty ? "—" : fixed(h.score)}</span><span class="meter"><i style="transform:scaleX(${h.score})"></i></span></div>`;
      })
      .join("");

    status.className = `status${empty ? "" : top.length ? " ok" : " bad"}`;
    status.innerHTML = !q
      ? "Write a question to search the chunks"
      : empty
        ? `${svg("x")}No known words, so the vector is all zeros`
        : top.length
          ? `${svg("check")}Top ${top.length}: ${top.map((h) => `[${h.chunk.n}]`).join(" ")}`
          : `${svg("x")}Nothing scores above ${MIN_SCORE}`;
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

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Ask something the help page answers",
      button: "Ask with no notes",
      validate: () => validateQuestion(panel),
      enter() {
        light(null);
        flow.active("app");
        questionStep(panel, state.question, (v) => (state.question = v), () => r.advance());
      },
    },
    {
      pending: "Asking…",
      caption: "With no notes, the model guesses. It sounds sure, and it's wrong",
      button: "Ask with notes",
      async enter(ctx) {
        light("plain");
        const q = (state.question = state.question.trim());
        flow.active("app");
        state.guess = GUESSES[topDim(embed(q))];
        panel.innerHTML = `${label("Prompt")}${promptHtml(q, null)}`;
        await flow.move(ctx, "app", "model", short(q, 18));
        flow.active("model");
        await ctx.wait(400);
        await flow.move(ctx, "model", "app", "answer", "bad");
        flow.active("app");
        const truth = pickNote(q, retrieve(q, TOP_K));
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:18px">${label("Answer")}<p class="answer made-up">${esc(state.guess)}</p></div>
          <div class="check-row bad reveal" style="--d:500ms">${svg("x")}${truth ? `Made up. The page says: ${esc(short(truth.chunk.text, 60))}` : "Made up. The page never says that"}</div>`,
        );
        await ctx.wait(900);
      },
    },
    {
      pending: "Searching…",
      caption: () => (state.hits.length ? "With retrieval, the closest chunks ride along in the prompt" : "Nothing matched, so the prompt carries no notes"),
      button: "Get the answer",
      async enter(ctx) {
        light("rag");
        flow.active("app");
        state.hits = retrieve(state.question, TOP_K);
        panel.innerHTML = `${label("Prompt", `<a href="#search">Where the notes come from ↑</a>`)}${promptHtml(state.question, state.hits)}`;
        await flow.move(ctx, "app", "model", `question + ${state.hits.length} notes`, "token");
        flow.active("model");
      },
    },
    {
      pending: "Thinking…",
      caption: () => (state.pick ? "Now it answers from the notes and cites the one it used" : "The notes don't cover it, so it says it doesn't know"),
      button: "Start over",
      async enter(ctx) {
        light("grounded");
        flow.active("model");
        const out = grounded(state.question, state.hits);
        state.pick = out.pick;
        await flow.move(ctx, "model", "app", "answer", "ok");
        flow.active("app");
        panel.innerHTML = `<div class="versus">
            <div>${label("No notes")}<p class="answer made-up">${esc(state.guess)}</p></div>
            <div class="reveal">${label("With notes")}${out.html}</div>
          </div>
          <div class="check-row ok reveal" style="--d:500ms">${svg("check")}${out.pick ? `Grounded in chunk ${out.pick.chunk.n}, so you can check it` : "No guess. Saying so beats making it up"}</div>`;
        await ctx.wait(900);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
