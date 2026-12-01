// Real binary and linear search, reported probe by probe. No DOM here.

export const SORTED = [3, 8, 12, 17, 21, 26, 30, 35, 41, 44, 50, 57, 63, 68, 72, 79];
// The same 16 numbers in a fixed shuffled order, so the "unsorted" demo is the same for everyone.
export const SHUFFLED = [44, 3, 68, 21, 79, 12, 57, 30, 8, 63, 26, 41, 72, 17, 50, 35];

export type Probe = {
  lo: number;
  hi: number;
  mid: number;
  value: number;
  // which way the target must be, judged from this probe
  go: "found" | "left" | "right";
};

export type Search = { probes: Probe[]; index: number };

export function binarySearch(arr: readonly number[], target: number): Search {
  const probes: Probe[] = [];
  let lo = 0;
  let hi = arr.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const value = arr[mid];
    const go = value === target ? "found" : value < target ? "right" : "left";
    probes.push({ lo, hi, mid, value, go });
    if (go === "found") return { probes, index: mid };
    if (go === "right") lo = mid + 1;
    else hi = mid - 1;
  }
  return { probes, index: -1 };
}

// Compares each search makes on a virtual sorted array arr[i] = 2 * i of length n.
// Nothing is allocated, so n can be in the millions.
export type Where = "first" | "middle" | "last" | "missing";

export function targetFor(n: number, where: Where) {
  if (where === "first") return 0;
  if (where === "middle") return 2 * Math.floor((n - 1) / 2);
  if (where === "last") return 2 * (n - 1);
  return 2 * (n - 1) + 1;
}

export function linearCompares(n: number, target: number) {
  // the value 2i sits at index i, so a hit at index i costs i + 1 compares
  return target % 2 === 0 && target / 2 < n ? target / 2 + 1 : n;
}

export function binaryCompares(n: number, target: number) {
  let lo = 0;
  let hi = n - 1;
  let count = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    count++;
    const v = 2 * mid;
    if (v === target) return count;
    if (v < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return count;
}

// Worst case for binary search on n items: floor(log2 n) + 1 probes.
export const worstBinary = (n: number) => Math.floor(Math.log2(n)) + 1;

// Slider position 0..24 to array size, 10 to 10,000,000 on a log scale.
export const sizeAt = (v: number) => Math.round(10 ** (1 + v / 4));
