// Operation counts, measured by running real loops with a counter. No DOM here.

export type Growth = "o1" | "ologn" | "on" | "onlogn" | "on2";

export const GROWTHS: Growth[] = ["o1", "ologn", "on", "onlogn", "on2"];

export const NOTATION: Record<Growth, string> = {
  o1: "O(1)",
  ologn: "O(log n)",
  on: "O(n)",
  onlogn: "O(n log n)",
  on2: "O(n²)",
};

// The same loops the code panel shows, each step counted.
export const COUNT: Record<Growth, (n: number) => number> = {
  o1: () => 1,
  ologn: (n) => {
    let steps = 0;
    for (let m = n; m > 1; m = Math.floor(m / 2)) steps++;
    return steps;
  },
  on: (n) => {
    let steps = 0;
    for (let i = 0; i < n; i++) steps++;
    return steps;
  },
  onlogn: (n) => {
    let steps = 0;
    for (let i = 0; i < n; i++) for (let j = 1; j < n; j *= 2) steps++;
    return steps;
  },
  on2: (n) => {
    let steps = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) steps++;
    return steps;
  },
};

// Closed forms of the loops above, for n far too big to loop over.
export const FORMULA: Record<Growth, (n: number) => number> = {
  o1: () => 1,
  ologn: (n) => (n > 1 ? Math.floor(Math.log2(n)) : 0),
  on: (n) => n,
  onlogn: (n) => n * (n > 1 ? Math.ceil(Math.log2(n)) : 0),
  on2: (n) => n * n,
};

// Slider position 0..30 to n, 1 to 1,000,000 on a log scale.
export const nAt = (v: number) => Math.round(10 ** (v / 5));

// Seconds to run `ops` simple steps at about a billion per second.
export const secondsFor = (ops: number) => ops / 1e9;

export type Duration = { value: number; unit: "ns" | "µs" | "ms" | "s" | "min" | "h" | "d" | "y" };

export function duration(seconds: number): Duration {
  const scale: [number, Duration["unit"]][] = [
    [365 * 86400, "y"],
    [86400, "d"],
    [3600, "h"],
    [60, "min"],
    [1, "s"],
    [1e-3, "ms"],
    [1e-6, "µs"],
  ];
  for (const [size, unit] of scale) if (seconds >= size) return { value: seconds / size, unit };
  return { value: seconds * 1e9, unit: "ns" };
}

// Three ways to scan an array, each counting its own steps on real data.
export type Algo = "pairs" | "twoPasses" | "set";

// 0..n-1: no duplicates, so every algorithm does its full amount of work.
export const distinct = (n: number) => Array.from({ length: n }, (_, i) => i);

export function run(algo: Algo, arr: number[]) {
  let steps = 0;
  if (algo === "pairs") {
    // has duplicates? compare every pair once
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        steps++;
        if (arr[i] === arr[j]) return steps;
      }
    }
  } else if (algo === "twoPasses") {
    // min, then max: two separate loops
    let min = Infinity;
    let max = -Infinity;
    for (const x of arr) {
      steps++;
      if (x < min) min = x;
    }
    for (const x of arr) {
      steps++;
      if (x > max) max = x;
    }
  } else {
    // has duplicates? one pass with a Set
    const seen = new Set<number>();
    for (const x of arr) {
      steps++;
      if (seen.has(x)) return steps;
      seen.add(x);
    }
  }
  return steps;
}
