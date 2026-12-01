// A real hash table with separate chaining. No DOM here, the demos only draw what it reports.

// FNV-1a, 32 bit, over UTF-16 code units. Small, fast and spreads short keys well.
export function fnv1a(key: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type HashName = "fnv" | "length" | "first";

export const HASHES: Record<HashName, (key: string) => number> = {
  fnv: fnv1a,
  length: (key) => key.length,
  first: (key) => key.charCodeAt(0) || 0,
};

export type Resize = { from: number; to: number; moved: number };

export type PutResult = {
  bucket: number;
  existed: boolean;
  resize: Resize | null;
};

export class ChainedTable {
  buckets: string[][];
  count = 0;

  constructor(size: number) {
    this.buckets = Array.from({ length: size }, () => []);
  }

  get size() {
    return this.buckets.length;
  }

  get load() {
    return this.count / this.size;
  }

  get longest() {
    return Math.max(0, ...this.buckets.map((c) => c.length));
  }

  index(key: string) {
    return fnv1a(key) % this.size;
  }

  // Adds the key, then doubles the table while keys / buckets is over maxLoad (null: never resize).
  put(key: string, maxLoad: number | null): PutResult {
    const chain = this.buckets[this.index(key)];
    if (chain.includes(key)) return { bucket: this.index(key), existed: true, resize: null };
    chain.push(key);
    this.count++;
    const resize = this.fit(maxLoad);
    return { bucket: this.index(key), existed: false, resize };
  }

  // Doubles and rehashes until the load factor is back under maxLoad. Counts the keys that changed bucket.
  fit(maxLoad: number | null): Resize | null {
    if (maxLoad === null || this.load <= maxLoad) return null;
    const from = this.size;
    const before = new Map<string, number>();
    this.buckets.forEach((chain, b) => chain.forEach((k) => before.set(k, b)));
    let size = from;
    while (this.count / size > maxLoad) size *= 2;
    const old = this.buckets;
    this.buckets = Array.from({ length: size }, () => []);
    for (const chain of old) for (const k of chain) this.buckets[this.index(k)].push(k);
    const moved = [...before].filter(([k, b]) => this.index(k) !== b).length;
    return { from, to: size, moved };
  }

  clear(size: number) {
    this.buckets = Array.from({ length: size }, () => []);
    this.count = 0;
  }
}

// How keys spread over `size` buckets under one hash function.
export function spread(keys: string[], hash: (key: string) => number, size: number) {
  const chains: string[][] = Array.from({ length: size }, () => []);
  for (const k of keys) chains[hash(k) % size].push(k);
  // finding the i-th key of a chain takes i compares
  const compares = chains.reduce((sum, c) => sum + (c.length * (c.length + 1)) / 2, 0);
  return {
    chains,
    longest: Math.max(...chains.map((c) => c.length)),
    empty: chains.filter((c) => c.length === 0).length,
    avg: compares / keys.length,
  };
}

export const WORDS = [
  "apple", "mango", "lemon", "grape", "peach", "melon", "guava", "kiwi", "plum", "pear",
  "tiger", "zebra", "panda", "koala", "otter", "eagle", "whale", "shark", "camel", "llama",
  "river", "cloud", "stone", "flame", "frost", "storm", "maple", "cedar", "coral", "amber",
];

// A second key that lands in the same bucket as `key`, so the walk-through always shows a collision.
export function collider(key: string, size: number) {
  const target = fnv1a(key) % size;
  for (let n = 0; ; n++) {
    for (const w of WORDS) {
      const cand = n ? `${w}${n}` : w;
      if (cand !== key && fnv1a(cand) % size === target) return cand;
    }
  }
}
