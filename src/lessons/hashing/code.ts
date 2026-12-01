// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { HashingCopy } from "./copy";

export const samples = (c: HashingCopy["code"]) => {

const sha = `async function sha256(text) {
  const bytes = new TextEncoder().encode(text);              //#encode
  const digest = await crypto.subtle.digest("SHA-256", bytes); //#digest
  return [...new Uint8Array(digest)]                         //#hex
    .map((b) => b.toString(16).padStart(2, "0")).join("");   //#hex
}`;

const avalanche = `const a = await sha256("hello");   //#a
const b = await sha256("hellp");   //#b

// ${c.halfFlip}
const flipped = countBits(xor(a, b)); //#diff`;

const size = `await sha256("a");              //#letter
await sha256(sentence);         //#sentence
await sha256(paragraph);        //#paragraph
await sha256(await book.bytes()); //#book

// ${c.everyDigest} //#out`;

const download = `// ${c.publishes}
const published = "3a7bd3e2…";                              //#publish

const file = await (await fetch(mirrorUrl)).arrayBuffer();   //#download
const digest = hex(await crypto.subtle.digest("SHA-256", file)); //#hash

if (digest !== published) {                                  //#compare
  throw new Error("checksum mismatch, don't run it");        //#bad
}
run(file);                                                   //#ok`;

const crack = `// ${c.checkOne}
(await sha256(guess)) === leaked;                 //#guess

// ${c.tryList}
for (const word of wordList) {                    //#list
  if ((await sha256(word)) === leaked) return word; //#list
}

// ${c.hashOnce}
for (const w of wordList) table.set(await sha256(w), w); //#table
table.get(user.hash);                             //#table

// ${c.randomSalt}
const salt = randomHex(16);                       //#salt
const hash = await sha256(salt + password);       //#salt`;

  return { sha, avalanche, size, download, crack };
};
