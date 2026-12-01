// A real byte-pair encoder, small enough to train in the browser on page load.
// Two flavors: a character-level trainer that records every step (for the walk-through),
// and a byte-level tokenizer like GPT-2's (for the sandboxes).

/* ---------- Walk-through: a few words, merged one pair at a time ---------- */

export type Word = { parts: string[]; n: number };
export type PairCount = { a: string; b: string; n: number };
export type TrainStep = { words: Word[]; pairs: PairCount[]; merged: PairCount | null; vocab: string[] };

function countPairs(words: Word[]): PairCount[] {
  const map = new Map<string, PairCount>();
  for (const w of words) {
    for (let i = 0; i + 1 < w.parts.length; i++) {
      const key = `${w.parts[i]}\u0000${w.parts[i + 1]}`;
      const hit = map.get(key);
      if (hit) hit.n += w.n;
      else map.set(key, { a: w.parts[i], b: w.parts[i + 1], n: w.n });
    }
  }
  // Stable sort: on a tie the pair seen first wins, the same rule the trainer uses.
  return [...map.values()].sort((x, y) => y.n - x.n);
}

function mergeParts(parts: string[], a: string, b: string) {
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i + 1 < parts.length && parts[i] === a && parts[i + 1] === b) {
      out.push(a + b);
      i++;
    } else out.push(parts[i]);
  }
  return out;
}

// steps[0] is the corpus split into characters, steps[k] is the state after k merges.
// steps[k].pairs are the counts that picked merge k + 1.
export function trainSteps(corpus: Record<string, number>, merges: number): TrainStep[] {
  let words: Word[] = Object.entries(corpus).map(([w, n]) => ({ parts: [...w], n }));
  const vocab = [...new Set(words.flatMap((w) => w.parts))].sort();
  const steps: TrainStep[] = [];
  let merged: PairCount | null = null;
  for (let m = 0; m <= merges; m++) {
    const pairs = countPairs(words);
    steps.push({ words, pairs, merged, vocab: [...vocab] });
    const top = pairs[0];
    if (!top || top.n < 2) break;
    words = words.map((w) => ({ parts: mergeParts(w.parts, top.a, top.b), n: w.n }));
    vocab.push(top.a + top.b);
    merged = top;
  }
  return steps;
}

// Encode one unseen word with the learned merges, in the order they were learned.
export function applyMerges(word: string, merges: PairCount[]) {
  const trail = [[...word]];
  for (const m of merges) trail.push(mergeParts(trail.at(-1)!, m.a, m.b));
  return trail;
}

/* ---------- Sandboxes: byte-level BPE, GPT-2 style ---------- */

const encoder = new TextEncoder();
const strict = new TextDecoder("utf-8", { fatal: true });

// GPT-2's pre-tokenizer: a word keeps the space in front of it, so " cat" and "cat" differ.
const WORD = /'(?:s|t|re|ve|m|ll|d)| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
export const splitWords = (text: string) => text.match(WORD) ?? [];

export type Tokenizer = { vocab: Uint8Array[]; ranks: Map<string, number> };
export type Token = { id: number; bytes: Uint8Array };

const join = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};

function mergeIds(ids: number[], a: number, b: number, id: number) {
  const out: number[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (i + 1 < ids.length && ids[i] === a && ids[i + 1] === b) {
      out.push(id);
      i++;
    } else out.push(ids[i]);
  }
  return out;
}

// Start from the 256 byte values, then learn `merges` new tokens from the corpus.
export function train(corpus: string, merges: number): Tokenizer {
  const counts = new Map<string, number>();
  for (const w of splitWords(corpus)) counts.set(w, (counts.get(w) ?? 0) + 1);
  const seqs = [...counts].map(([w, n]) => ({ ids: [...encoder.encode(w)], n }));
  const vocab = Array.from({ length: 256 }, (_, i) => Uint8Array.of(i));
  const ranks = new Map<string, number>();
  for (let m = 0; m < merges; m++) {
    const pairs = new Map<string, number>();
    for (const s of seqs) {
      for (let i = 0; i + 1 < s.ids.length; i++) {
        const key = `${s.ids[i]},${s.ids[i + 1]}`;
        pairs.set(key, (pairs.get(key) ?? 0) + s.n);
      }
    }
    let best = "";
    let bestN = 1;
    for (const [key, n] of pairs) {
      if (n > bestN) {
        best = key;
        bestN = n;
      }
    }
    if (!best) break;
    const [a, b] = best.split(",").map(Number);
    const id = vocab.length;
    vocab.push(join(vocab[a], vocab[b]));
    ranks.set(best, id);
    for (const s of seqs) s.ids = mergeIds(s.ids, a, b, id);
  }
  return { vocab, ranks };
}

// Encode text. `limit` caps how many of the learned merges may be used (the slider in demo 3).
export function encode(tok: Tokenizer, text: string, limit = Infinity): Token[] {
  const maxId = 256 + limit;
  const out: Token[] = [];
  for (const w of splitWords(text)) {
    let ids = [...encoder.encode(w)];
    for (;;) {
      let best = Infinity;
      let at = -1;
      for (let i = 0; i + 1 < ids.length; i++) {
        const r = tok.ranks.get(`${ids[i]},${ids[i + 1]}`);
        if (r !== undefined && r < best && r < maxId) {
          best = r;
          at = i;
        }
      }
      if (at < 0) break;
      ids = mergeIds(ids, ids[at], ids[at + 1], best);
    }
    for (const id of ids) out.push({ id, bytes: tok.vocab[id] });
  }
  return out;
}

export const byteLength = (text: string) => encoder.encode(text).length;

// What a token looks like on screen. A token that is only part of a character (half an emoji)
// isn't valid UTF-8 on its own, so it shows as its hex bytes.
export function show(bytes: Uint8Array): { text: string; partial: boolean } {
  try {
    return { text: strict.decode(bytes), partial: false };
  } catch {
    return { text: [...bytes].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" "), partial: true };
  }
}

/* ---------- Training text and samples ---------- */

// Plain English, written for this lesson. The tokenizer only ever sees this, so English
// text gets short token lists and everything else falls back toward single bytes.
export const CORPUS = `A tokenizer is the first thing that reads your message. The model never sees the letters you type. It sees a list of numbers, and each number stands for a token. Most tokens are common words or the pieces that words are made of.

When people write in English they use the same small words again and again: the, and, to, of, in, is, that, it, for, you, with, on, this, was, are, be, have, not, at, they, from, but, we, what, can, all, will, one, there, their, about, would, when, which, how, more, some, could, other, than, into, then, only, also, after, because, these, most.

A word that shows up all the time is worth a token of its own. A rare word is not, so the tokenizer builds it from smaller parts that it has seen before. Reading, reader, readers and readable share a start. Working, worked, worker and workers share one too. The endings come back as well: ing, ed, er, ers, tion, ment, ness, able, ly.

This is how the model can read a word it has never seen. It has a token for every byte, so the worst case is one token per byte. That is slow, but it never fails. The better case is one token for the whole word, and that happens for the words that were common in the text the tokenizer learned from.

The tokenizer learns by counting. It starts with single bytes, counts every pair of neighbors, and joins the pair that shows up the most into a new token. Then it counts again with the new token in place, and joins the next pair. After many rounds the common words are whole tokens, and the rest are split into pieces that are still useful.

That is also why the same sentence can cost a different number of tokens in another language, in code, or with emoji. The model was trained on text, and the tokenizer was trained on text, and both are better at the kind of text they saw the most. When you pay for a model by the token, that difference is part of the bill.

Think about the time you spend on the things you read every day. The news, a message from a friend, the notes from a meeting at work, a long article about the weather this week. Each of them goes through the same tokenizer before the model can do anything with it.

The weather is nice today, so we are going for a walk in the park. The park is close to where we live, and it is nice in the morning and in the evening. When the weather is good, a lot of people are out for a walk, and some of them are going to work. When the weather is bad, we stay in and read, or we work on something at home. Today the weather is warm, so we are going out after lunch.

We are going to meet some friends for dinner this evening. They live on the other side of the city, so it is a long walk, but the weather is nice and we have time. We will talk about work, about the people we know, and about the places we want to go this year. Then we are going to walk back home, and the day will be over.

The people who make a model want it to be good at many things. They want it to read a long document and answer a question about it. They want it to write a message, a story or a program. They want it to work in many languages, not only in English. All of that starts with the tokenizer, so the people who build one think about it for a long time before they train the model.

A good tokenizer has a token for every common word and for the common parts of words. It does not need a token for every word in the world, because it can always build a word from smaller parts. A bigger vocabulary means fewer tokens for the same text, which makes the model faster and lets it read more at once. A smaller vocabulary means the model has fewer tokens to learn. The people who build the model have to pick a size that works for them, and most pick a number between thirty thousand and two hundred thousand.

So the next time you type a message, think about the tokens. The common words you use every day are cheap. The rare words, the names, the numbers and the emoji are split into smaller pieces, and each piece is one more token for the model to read.`;

export const SAMPLES = {
  en: "The weather is nice today, so we are going for a walk.",
  id: "Cuacanya cerah hari ini, jadi kami mau jalan-jalan sore.",
  code: "for (let i = 0; i < items.length; i++) total += items[i];",
  emoji: "Order #48213 shipped 🚚 arrives 12/09 🎉",
} as const;

export type SampleKey = keyof typeof SAMPLES;

// The classic toy corpus from the paper that brought BPE to NLP (Sennrich et al., 2016).
export const TOY: Record<string, number> = { low: 5, lower: 2, newest: 6, widest: 3 };
