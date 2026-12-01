// A small simulated cache hierarchy: L1, L2 and L3 with 64-byte lines, set associative, LRU.
// No DOM. Sizes and latencies are typical for one desktop core; real chips differ a little.

export const LINE = 64;
export const LEVELS = ["L1", "L2", "L3", "RAM"] as const;
// Rough load-to-use latency in ns at about 4 GHz.
export const LAT = [1, 4, 12, 80] as const;
export const SPECS = [
  { size: 32 << 10, ways: 8 },
  { size: 1 << 20, ways: 16 },
  { size: 8 << 20, ways: 16 },
] as const;

// L1 data cache: 32 KB / 64 B lines / 8 ways = 64 sets, so 6 offset bits, 6 set bits, the rest is the tag.
export const L1_SETS = SPECS[0].size / LINE / SPECS[0].ways;
export const splitAddress = (addr: number) => ({
  offset: addr & (LINE - 1),
  set: (addr >>> 6) & (L1_SETS - 1),
  tag: addr >>> 12,
});
export const hex = (n: number, pad = 0) => "0x" + n.toString(16).toUpperCase().padStart(pad, "0");
export const bits = (n: number, width: number) => n.toString(2).padStart(width, "0");

// The L1 set the walk-through reads from: 8 ways, each with a tag and how many reads ago it was used.
export const SET_WAYS = [
  { tag: 0x3a2, age: 3 },
  { tag: 0x118, age: 41 },
  { tag: 0x7f0, age: 1 },
  { tag: 0x0c4, age: 12 },
  { tag: 0x5e9, age: 97 },
  { tag: 0x2b7, age: 6 },
  { tag: 0x640, age: 28 },
  { tag: 0x1d3, age: 2 },
];
export const lruWay = (ways: { age: number }[]) => ways.reduce((best, w, i) => (w.age > ways[best].age ? i : best), 0);

class Level {
  private sets: number;
  private ways: number;
  private tags: Int32Array;
  private stamp: Float64Array;
  private clock = 0;

  constructor(size: number, ways: number) {
    this.ways = ways;
    this.sets = size / LINE / ways;
    this.tags = new Int32Array(this.sets * ways).fill(-1);
    this.stamp = new Float64Array(this.sets * ways);
  }

  // Look for `line`. On a hit, mark it used. On a miss, put it in its set over the way used longest ago.
  access(line: number) {
    const base = (line & (this.sets - 1)) * this.ways;
    let victim = base;
    for (let w = 0; w < this.ways; w++) {
      const i = base + w;
      if (this.tags[i] === line) {
        this.stamp[i] = ++this.clock;
        return true;
      }
      if (this.stamp[i] < this.stamp[victim]) victim = i;
    }
    this.tags[victim] = line;
    this.stamp[victim] = ++this.clock;
    return false;
  }
}

// Reads walk L1, L2, L3, then RAM. The line ends up in every level it missed.
// Returns 0 for L1, 1 for L2, 2 for L3, 3 for RAM.
export function hierarchy() {
  const levels = SPECS.map((s) => new Level(s.size, s.ways));
  return (addr: number) => {
    const line = Math.floor(addr / LINE);
    for (let k = 0; k < 3; k++) if (levels[k].access(line)) return k;
    return 3;
  };
}

export type Tally = { counts: [number, number, number, number]; reads: number; ns: number };
const tally = (): Tally => ({ counts: [0, 0, 0, 0], reads: 0, ns: 0 });
const add = (t: Tally, lvl: number) => {
  t.counts[lvl]++;
  t.reads++;
  t.ns += LAT[lvl];
};
export const avgNs = (t: Tally) => (t.reads ? t.ns / t.reads : 0);

// Deterministic shuffle so the same size always gives the same walk.
function shuffled(n: number) {
  const a = new Int32Array(n);
  for (let i = 0; i < n; i++) a[i] = i;
  let s = 0x9e3779b9;
  for (let i = n - 1; i > 0; i--) {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    const j = s % (i + 1);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

// A pointer chase over `bytes`: one read per line, in a random cycle, so nothing can guess the next one.
// The first lap warms the caches, the second lap is measured.
export function chase(bytes: number): Tally {
  const lines = Math.max(1, Math.floor(bytes / LINE));
  const order = shuffled(lines);
  const read = hierarchy();
  for (let i = 0; i < lines; i++) read(order[i] * LINE);
  const t = tally();
  for (let i = 0; i < lines; i++) add(t, read(order[i] * LINE));
  return t;
}

export type Walk = Tally & { corner: number[]; sampled: number };
export const CORNER_ROWS = 8;
export const CORNER_COLS = 16;
// The walk repeats the same pattern every 16 ints, so the first 64 rows (or columns) are enough to measure it.
const LANES = 64;

// Sum an n × n matrix of 4-byte ints, stored row by row, in row or column order.
// `corner` keeps which level served each of the top-left 8 × 16 cells.
export function walk(n: number, order: "rows" | "cols"): Walk {
  const read = hierarchy();
  const t = tally();
  const corner = new Array<number>(CORNER_ROWS * CORNER_COLS).fill(0);
  const visit = (i: number, j: number) => {
    const lvl = read((i * n + j) * 4);
    add(t, lvl);
    if (i < CORNER_ROWS && j < CORNER_COLS) corner[i * CORNER_COLS + j] = lvl;
  };
  const lanes = Math.min(n, LANES);
  if (order === "rows") {
    for (let i = 0; i < lanes; i++) for (let j = 0; j < n; j++) visit(i, j);
  } else {
    for (let j = 0; j < lanes; j++) for (let i = 0; i < n; i++) visit(i, j);
  }
  return { ...t, corner, sampled: lanes * n };
}

export const fmtBytes = (b: number) => (b >= 1 << 20 ? `${b / (1 << 20)} MB` : `${b / 1024} KB`);
