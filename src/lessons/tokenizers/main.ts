import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { CORPUS, SAMPLES, TOY, applyMerges, byteLength, encode, show, train, trainSteps, type PairCount, type SampleKey, type Token, type Word } from "./bpe";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

// One token as a chip. A leading space shows as a dot, half a character shows as hex.
function chip(t: Token, i: number) {
  const s = show(t.bytes);
  if (s.partial) return `<span class="bpe-chip c${i % 4} hex" title="id ${t.id}">${s.text}</span>`;
  const text = esc(s.text).replace(/ /g, `<span class="sp" aria-label="${T.play.space}">·</span>`);
  return `<span class="bpe-chip c${i % 4}" title="id ${t.id}">${text}</span>`;
}
const chips = (tokens: Token[]) => tokens.map(chip).join("");

/* ---------- 01 Learn merges from a tiny corpus ---------- */
{
  const root = byId("train-flow");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const MERGES = 4;
  const states = trainSteps(TOY, MERGES);
  const merges = states.slice(1).map((s) => s.merged!);
  const light = (train: string | null, enc: string | null = null) => {
    lightCode("train", train);
    lightCode("encode-word", enc);
  };

  const part = (p: string, fresh: string | null, d = 0) =>
    `<span class="bpe-part${p === fresh ? " new" : ""}${d ? " reveal" : ""}"${d ? ` style="--d:${d}ms"` : ""}>${esc(p)}</span>`;
  const wordRows = (words: Word[], fresh: string | null = null, stagger = false) =>
    `<div class="bpe-words">${words
      .map(
        (w, r) =>
          `<div class="bpe-word"><span class="bpe-parts">${w.parts.map((p, k) => part(p, fresh, stagger ? 120 + r * 220 + k * 70 : 0)).join("")}</span><span class="bpe-times">${T.train.times(w.n)}</span></div>`,
      )
      .join("")}</div>`;
  const vocabRow = (vocab: string[], fresh: string | null = null) =>
    `<div class="bpe-vocab">${label(T.train.vocab(vocab.length))}<p>${vocab.map((v) => `<span class="${v === fresh ? "new" : ""}">${esc(v)}</span>`).join("")}</p></div>`;
  const pairRows = (pairs: PairCount[], step = 0) => {
    const top = pairs.slice(0, 5);
    const max = top[0].n;
    const tie = pairs.length > 1 && pairs[0].n === pairs[1].n;
    return `<div class="bpe-pairs">${label(T.train.pairs)}${top
      .map(
        (p, k) =>
          `<div class="bpe-pair reveal${k === 0 ? " top" : ""}" style="--d:${k * step}ms"><span class="bpe-pair-name">${esc(p.a)} + ${esc(p.b)}</span><span class="bpe-track"><i style="transform:scaleX(${p.n / max})"></i></span><span class="bpe-num">${p.n}</span></div>`,
      )
      .join("")}${tie ? `<p class="bpe-tie reveal" style="--d:${5 * step}ms">${T.train.tie}</p>` : ""}</div>`;
  };

  // State after merge k: the words with the new token lit, then the recount that picks merge k + 1.
  async function mergeStep(ctx: Ctx, k: number) {
    const s = states[k];
    const tok = s.merged!.a + s.merged!.b;
    light("merge");
    panel.innerHTML = `${label(T.train.words)}${wordRows(states[k - 1].words)}`;
    await ctx.wait(500);
    panel.innerHTML = `${label(T.train.words, ` <b>${T.train.newToken}: ${esc(tok)}</b>`)}${wordRows(s.words, tok)}${vocabRow(s.vocab, tok)}`;
    if (k === MERGES) return;
    await ctx.wait(900);
    light("count");
    panel.insertAdjacentHTML("beforeend", pairRows(s.pairs, 120));
  }

  const nextButton = (k: number) => () => (k < MERGES ? T.train.merge(states[k].pairs[0].a, states[k].pairs[0].b) : T.train.encodeNew);

  const steps: Step[] = [
    {
      caption: T.train.intro,
      button: T.train.split,
      enter() {
        light(null);
        panel.innerHTML = `${label(T.train.corpus)}<div class="bpe-corpus">${Object.entries(TOY)
          .map(([w, n]) => `<span>${esc(w)} <small>${T.train.times(n)}</small></span>`)
          .join("")}</div>`;
      },
    },
    {
      pending: T.train.splitting,
      caption: T.train.asChars,
      button: T.train.count,
      async enter(ctx) {
        light("split");
        panel.innerHTML = `${label(T.train.corpus)}${wordRows(states[0].words, null, true)}`;
        await ctx.wait(1300);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal">${vocabRow(states[0].vocab)}</div>`);
      },
    },
    {
      pending: T.train.counting,
      caption: () => T.train.counted(states[0].pairs[0].a, states[0].pairs[0].b, states[0].pairs[0].n),
      button: nextButton(0),
      async enter(ctx) {
        light("count");
        panel.innerHTML = `${label(T.train.corpus)}${wordRows(states[0].words)}${pairRows(states[0].pairs, 220)}`;
        await ctx.wait(1400);
      },
    },
    ...Array.from({ length: MERGES }, (_, i): Step => {
      const k = i + 1;
      const m = states[k].merged!;
      return {
        pending: T.train.merging,
        caption: T.train.merged(k, m.a + m.b, m.n),
        button: nextButton(k),
        enter: (ctx) => mergeStep(ctx, k),
      };
    }),
    {
      pending: T.train.encoding,
      caption: () => T.train.encoded(applyMerges(T.train.unseen, merges).at(-1)!.length),
      button: T.train.startOver,
      async enter(ctx) {
        light(null, "encode");
        const trail = applyMerges(T.train.unseen, merges);
        panel.innerHTML = `${label(T.train.encodeLabel)}<div class="bpe-trail"></div>`;
        const box = panel.querySelector<HTMLElement>(".bpe-trail")!;
        for (let k = 0; k < trail.length; k++) {
          const rule = k ? `${T.train.mergeRule} ${esc(merges[k - 1].a)} + ${esc(merges[k - 1].b)}` : "";
          const fresh = k ? merges[k - 1].a + merges[k - 1].b : null;
          box.insertAdjacentHTML(
            "beforeend",
            `<div class="bpe-word reveal"><span class="bpe-parts">${trail[k].map((p) => part(p, fresh)).join("")}</span><span class="bpe-times">${rule}</span></div>`,
          );
          await ctx.wait(700);
        }
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- Shared tokenizer for 02 and 03, trained on page load ---------- */
const MAX_MERGES = 300;
const tok = train(CORPUS, MAX_MERGES);
const wordCount = (text: string) => text.match(/\p{L}+/gu)?.length ?? 0;

/* ---------- 02 Tokenize your own text ---------- */
{
  const input = byId("bpe-input") as HTMLInputElement;
  const chipsEl = byId("bpe-chips");
  const idsEl = byId("bpe-ids");
  const charsEl = byId("bpe-chars");
  const bytesEl = byId("bpe-bytes");
  const countEl = byId("bpe-count");
  const ratioEl = byId("bpe-ratio");
  const status = byId("bpe-status");
  const hexNote = byId("bpe-hex-note");

  function paint() {
    const text = input.value;
    if (!text) {
      chipsEl.innerHTML = `<span class="bpe-empty">${T.play.empty}</span>`;
      idsEl.textContent = "-";
      charsEl.textContent = bytesEl.textContent = countEl.textContent = "0";
      ratioEl.textContent = "-";
      status.className = "status";
      status.textContent = T.play.typeSome;
      hexNote.hidden = true;
      lightCode("tokenize", null);
      lightCode("decode", null);
      return;
    }
    const tokens = encode(tok, text);
    const chars = [...text].length;
    const bytes = byteLength(text);
    const words = wordCount(text);
    const partial = tokens.some((t) => show(t.bytes).partial);
    chipsEl.innerHTML = chips(tokens);
    idsEl.textContent = tokens.map((t) => t.id).join(", ");
    charsEl.textContent = String(chars);
    bytesEl.textContent = String(bytes);
    countEl.textContent = String(tokens.length);
    ratioEl.textContent = (chars / tokens.length).toFixed(1);
    hexNote.hidden = !partial;

    const per = words ? ` · ${T.play.perWord(tokens.length, words)}` : "";
    if (tokens.length >= bytes * 0.8) {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${T.play.bytesOnly}${per}`;
    } else if (words && tokens.length / words <= 1.5) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.play.english}${per}`;
    } else {
      status.className = "status bpe-warn";
      status.innerHTML = `${svg("layers")}${T.play.other}${per}`;
    }
    lightCode("tokenize", partial ? ["bytes", "ids"] : ["split", "merge", "ids"]);
    lightCode("decode", "decode");
  }

  input.addEventListener("input", () => {
    paint();
    flash(countEl);
  });
  document.querySelectorAll<HTMLElement>("#play [data-sample]").forEach((b) =>
    b.addEventListener("action", () => {
      input.value = SAMPLES[b.dataset.sample as SampleKey];
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  );
  paint();
}

/* ---------- 03 Grow the vocabulary ---------- */
{
  const picker = byId("vocab-sample");
  const slider = byId("vocab-slider");
  const now = byId("vocab-now");
  const countEl = byId("vocab-count");
  const chipsEl = byId("vocab-chips");
  const barBytes = byId("vocab-bar-bytes");
  const barTokens = byId("vocab-bar-tokens");
  const bytesEl = byId("vocab-bytes");
  const tokensEl = byId("vocab-tokens");
  const status = byId("vocab-status");
  let sample: SampleKey = "en";
  let merges = 0;

  function paint() {
    const text = SAMPLES[sample];
    const tokens = encode(tok, text, merges);
    const bytes = byteLength(text);
    now.innerHTML = `${merges} <small>${T.vocab.size} ${256 + merges}</small>`;
    countEl.textContent = String(tokens.length);
    chipsEl.innerHTML = chips(tokens);
    barBytes.style.transform = "scaleX(1)";
    barTokens.style.transform = `scaleX(${tokens.length / bytes})`;
    bytesEl.textContent = String(bytes);
    tokensEl.textContent = String(tokens.length);

    if (merges === 0) {
      status.className = "status bpe-warn";
      status.innerHTML = `${svg("layers")}${T.vocab.bytesOnly(tokens.length)}`;
    } else if (tokens.length === bytes) {
      status.className = "status bpe-warn";
      status.innerHTML = `${svg("layers")}${T.vocab.none(tokens.length)}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("zap")}${T.vocab.saved(tokens.length, Math.round((1 - tokens.length / bytes) * 100))}`;
    }
    lightCode("vocab", merges === 0 ? ["limit", "zero"] : ["limit", "encode"]);
  }

  picker.addEventListener("valuechange", (e) => {
    sample = ((e as CustomEvent<{ value: string | null }>).detail.value ?? sample) as SampleKey;
    paint();
  });
  slider.addEventListener("valuechange", (e) => {
    merges = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}
