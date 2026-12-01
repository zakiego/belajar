// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const sha = `async function sha256(text) {
  const bytes = new TextEncoder().encode(text);              //#encode
  const digest = await crypto.subtle.digest("SHA-256", bytes); //#digest
  return [...new Uint8Array(digest)]                         //#hex
    .map((b) => b.toString(16).padStart(2, "0")).join("");   //#hex
}`;

export const avalanche = `const a = await sha256("hello");   //#a
const b = await sha256("hellp");   //#b

// about half of the 256 bits flip
const flipped = countBits(xor(a, b)); //#diff`;

export const size = `await sha256("a");              //#letter
await sha256(sentence);         //#sentence
await sha256(paragraph);        //#paragraph
await sha256(await book.bytes()); //#book

// every digest is 32 bytes, 64 hex characters //#out`;

export const download = `// the official site publishes this next to the link
const published = "3a7bd3e2…";                              //#publish

const file = await (await fetch(mirrorUrl)).arrayBuffer();   //#download
const digest = hex(await crypto.subtle.digest("SHA-256", file)); //#hash

if (digest !== published) {                                  //#compare
  throw new Error("checksum mismatch, don't run it");        //#bad
}
run(file);                                                   //#ok`;

export const crack = `// check one guess
(await sha256(guess)) === leaked;                 //#guess

// or try a whole list of common passwords
for (const word of wordList) {                    //#list
  if ((await sha256(word)) === leaked) return word; //#list
}

// hash the list once, then look up any user
for (const w of wordList) table.set(await sha256(w), w); //#table
table.get(user.hash);                             //#table

// a random salt per user makes every hash new
const salt = randomHex(16);                       //#salt
const hash = await sha256(salt + password);       //#salt`;
