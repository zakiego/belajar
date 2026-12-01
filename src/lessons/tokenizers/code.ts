// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { TokenizersCopy } from "./copy";

export const samples = (c: TokenizersCopy["code"]) => {

const train = `// ${c.startChars}
let words = corpus.map(([w, n]) => ({ parts: [...w], n })); //#split
const merges = [];
for (let m = 0; m < numMerges; m++) {
  // ${c.countWeighted}
  const pairs = countPairs(words);                    //#count
  const [a, b] = mostFrequent(pairs);                 //#count
  // ${c.joinTop}
  words = words.map((w) => mergePair(w, a, b));       //#merge
  merges.push([a, b]);                                //#merge
  vocab.push(a + b);                                  //#merge
}`;

const encodeWord = `function encodeWord(word, merges) {
  let parts = [...word];                     //#encode
  // ${c.replay}
  for (const [a, b] of merges) {             //#encode
    parts = mergePair(parts, a, b);          //#encode
  }
  return parts;                              //#encode
}`;

const tokenize = `function encode(text) {
  // ${c.gptSplit}
  const words = text.match(/ ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+/gu); //#split
  const ids = [];
  for (const word of words) {
    // ${c.fromBytes}
    let parts = [...new TextEncoder().encode(word)];    //#bytes
    // ${c.lowestRank}
    while (true) {                                      //#merge
      const pair = lowestRankPair(parts, ranks);        //#merge
      if (!pair) break;                                 //#merge
      parts = mergePair(parts, pair, ranks[pair]);      //#merge
    }
    ids.push(...parts);                                 //#ids
  }
  return ids;
}`;

const decode = `// ${c.decode}
const bytes = ids.flatMap((id) => [...vocab[id]]); //#decode
new TextDecoder().decode(new Uint8Array(bytes));    //#decode`;

const vocab = `// ${c.fewer}
const merges = learned.slice(0, n);         //#limit
const vocabSize = 256 + merges.length;      //#limit

// ${c.zero}
if (n === 0) ids = [...utf8(text)];         //#zero
else ids = encode(text, merges);            //#encode`;

  return { train, encodeWord, tokenize, decode, vocab };
};
