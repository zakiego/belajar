// The math of picking the next token: softmax, temperature, top-k, top-p, then a weighted draw.
// The scores are made up for the lesson, the math on them is the real thing.

export type Cand = { token: string; logit: number };

export const PROMPT = "The cat sat on the";

// The ten best-scoring next tokens for PROMPT. A real model scores its whole vocabulary,
// 50,000 to 200,000 tokens, but everything past these ten is close to zero after softmax.
export const NEXT: Cand[] = [
  { token: " mat", logit: 4.1 },
  { token: " floor", logit: 3.4 },
  { token: " couch", logit: 3.0 },
  { token: " bed", logit: 2.6 },
  { token: " roof", logit: 1.9 },
  { token: " table", logit: 1.5 },
  { token: " windowsill", logit: 1.1 },
  { token: " keyboard", logit: 0.7 },
  { token: " moon", logit: -0.6 },
  { token: " banana", logit: -1.5 },
];

// Softmax of logits / temperature. Temperature 0 is the limit: all the weight on the top score.
export function softmax(logits: number[], temperature = 1): number[] {
  if (temperature <= 0) {
    const top = logits.indexOf(Math.max(...logits));
    return logits.map((_, i) => (i === top ? 1 : 0));
  }
  const scaled = logits.map((l) => l / temperature);
  const max = Math.max(...scaled);
  const exps = scaled.map((s) => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

export type Cut = "kept" | "topk" | "topp";
export type Shaped = { probs: number[]; cut: Cut[]; final: number[] };

// Temperature, then top-k, then top-p (nucleus), then rescale what's left to sum to 1.
// Top-p keeps the fewest top tokens whose probabilities add up to at least p.
export function shape(logits: number[], temperature: number, topK: number, topP: number): Shaped {
  const probs = softmax(logits, temperature);
  const order = probs.map((_, i) => i).sort((a, b) => probs[b] - probs[a]);
  const cut: Cut[] = probs.map(() => "kept");
  let sum = 0;
  let full = false;
  order.forEach((i, rank) => {
    if (rank >= topK) cut[i] = "topk";
    else if (full) cut[i] = "topp";
    else {
      sum += probs[i];
      if (sum >= topP - 1e-9) full = true;
    }
  });
  const final = probs.map((p, i) => (cut[i] === "kept" ? p / sum : 0));
  return { probs, cut, final };
}

// Walk the cumulative probabilities until r (0 to 1) falls inside one.
export function drawIndex(final: number[], r: number) {
  let acc = 0;
  let last = 0;
  for (let i = 0; i < final.length; i++) {
    if (!final[i]) continue;
    last = i;
    acc += final[i];
    if (r < acc) return i;
  }
  return last;
}

export const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/* ---------- A toy model for demo 3: it only looks at the last token ---------- */

const T = (pairs: [string, number][]): Cand[] => pairs.map(([token, logit]) => ({ token, logit }));
const PLACE = T([[" mat", 3.0], [" couch", 2.6], [" floor", 2.4], [" bed", 2.2], [" roof", 1.2]]);
const ARTICLE = T([[" the", 4.0], [" a", 2.6], [" my", 2.0], [" her", 1.4], [" his", 1.2]]);
const END = T([[".", 3.2], [" and", 2.4], [" all", 1.2], [" again", 0.9], [" softly", 0.6]]);
const ADVERB = T([[".", 3.4], [" and", 2.2], [" on", 1.2], [" again", 0.6], [" all", 0.4]]);

const TABLE: Record<string, Cand[]> = {
  " cat": T([[" sat", 3.0], [" slept", 2.4], [" ran", 2.0], [" jumped", 1.6], [" purred", 1.2]]),
  " sat": T([[" on", 3.5], [" by", 2.2], [" under", 1.8], [" quietly", 1.0], [".", 0.5]]),
  " slept": T([[" on", 2.8], [" all", 2.2], [" in", 2.0], [".", 1.5], [" under", 1.2]]),
  " ran": T([[" to", 3.0], [" away", 2.4], [" under", 2.2], [" across", 1.8], [".", 0.8]]),
  " jumped": T([[" on", 3.0], [" over", 2.6], [" onto", 2.4], [" off", 1.6], [".", 0.6]]),
  " purred": T([[".", 2.6], [" softly", 2.2], [" on", 2.0], [" all", 1.6], [" in", 1.4]]),
  " and": T([[" slept", 2.6], [" purred", 2.4], [" ran", 2.0], [" sat", 1.8], [" jumped", 1.6]]),
  " all": T([[" day", 3.5], [" night", 3.0], [" morning", 2.2], [" afternoon", 1.8], [" week", 1.0]]),
  " away": T([[".", 3.0], [" from", 2.6], [" again", 1.4], [" and", 1.2], [" softly", 0.6]]),
  " quietly": ADVERB,
  " softly": ADVERB,
  " again": ADVERB,
};
for (const w of [" on", " by", " under", " in", " to", " across", " over", " onto", " off", " from"]) TABLE[w] = ARTICLE;
for (const w of [" the", " a", " my", " her", " his"]) TABLE[w] = PLACE;

export const START = ["The", " cat"];
export const MAX_TOKENS = 16;

// The model's top five candidates after `last`. Anything it has no row for is a noun, so it ends the clause.
export const toyNext = (last: string): Cand[] => TABLE[last] ?? END;
