// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { SamplingCopy } from "./copy";

export const samples = (c: SamplingCopy["code"]) => {

const softmax = `function softmax(logits) {
  // ${c.stable}
  const max = Math.max(...logits);                     //#softmax
  const exps = logits.map((l) => Math.exp(l - max));   //#softmax
  const sum = exps.reduce((a, b) => a + b);            //#softmax
  return exps.map((e) => e / sum);                     //#softmax
}`;

const sample = `function sample(logits, { temperature, topK, topP }) {
  // ${c.greedy}
  if (temperature === 0) return argmax(logits);            //#greedy
  // ${c.sharpen}
  const probs = softmax(logits.map((l) => l / temperature)); //#temp
  // ${c.topk}
  const order = argsortDesc(probs).slice(0, topK);         //#topk
  // ${c.topp}
  const kept = [];
  let sum = 0;
  for (const i of order) {                                 //#topp
    kept.push(i);                                          //#topp
    sum += probs[i];                                       //#topp
    if (sum >= topP) break;                                //#topp
  }
  // ${c.draw}
  let r = Math.random() * sum;                             //#draw
  for (const i of kept) {                                  //#draw
    r -= probs[i];                                         //#draw
    if (r < 0) return i;                                   //#draw
  }
  return kept.at(-1);
}`;

const generate = `let tokens = tokenize("The cat");
while (tokens.length < 16) {
  const logits = model(tokens);                         //#model
  const next = sample(logits, { temperature });         //#sample
  // ${c.loop}
  tokens.push(next);                                    //#append
  if (next === ".") break;                              //#stop
}`;

  return { softmax, sample, generate };
};
