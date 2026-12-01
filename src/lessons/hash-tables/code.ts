// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { HashTablesCopy } from "./copy";

export const samples = (c: HashTablesCopy["code"]) => {

const hash = `// ${c.hashFn}
function hash(key) {                          //#hash
  let h = 0x811c9dc5;                         //#hash
  for (let i = 0; i < key.length; i++) {      //#hash
    h = Math.imul(h ^ key.charCodeAt(i), 0x01000193); //#hash
  }
  return h >>> 0;                             //#hash
}`;

const table = `class HashTable {
  buckets = Array.from({ length: 8 }, () => []);

  put(key, value) {
    const i = hash(key) % this.buckets.length;    //#index,put
    const chain = this.buckets[i];                //#put,chain
    const hit = chain.find((e) => e[0] === key);  //#chain
    if (hit) hit[1] = value; // ${c.replace}
    else chain.push([key, value]);                //#put,chain
  }

  get(key) {
    const i = hash(key) % this.buckets.length;    //#get
    for (const [k, v] of this.buckets[i]) {       //#get
      if (k === key) return v;                    //#found
    }
    return undefined; // ${c.notHere}
  }
}`;

const grow = `put(key, value) {
  const chain = this.buckets[hash(key) % this.buckets.length]; //#put
  if (chain.some((e) => e[0] === key)) return;         //#same
  chain.push([key, value]);                            //#put
  this.count++;                                        //#put
  // ${c.tooFull}
  if (this.count / this.buckets.length > 0.75) {       //#check
    this.resize();                                     //#grow
  }
}

resize() {
  const old = this.buckets;                             //#grow
  this.buckets = Array.from({ length: old.length * 2 }, () => []); //#grow
  // ${c.everyKey}
  for (const chain of old) {                            //#grow
    for (const [k, v] of chain) {                       //#grow
      this.buckets[hash(k) % this.buckets.length].push([k, v]); //#grow
    }
  }
}`;

const spread = `// ${c.sameData}
const hashes = {
  fnv1a: (key) => hash(key),                 //#fnv
  length: (key) => key.length,               //#length
  firstLetter: (key) => key.charCodeAt(0),   //#first
};

for (const word of words) {
  const i = hashes[name](word) % size;       //#fnv,length,first
  buckets[i].push(word);                     //#fnv,length,first
}`;

  return { hash, table, grow, spread };
};
