// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { BigOCopy } from "./copy";

export const samples = (c: BigOCopy["code"]) => {

const shapes = `function first(arr) {
  return arr[0]; // ${c.oneStep}      //#o1
}

function halvings(n) {
  let steps = 0;
  for (let m = n; m > 1; m = Math.floor(m / 2)) steps++; //#ologn
  return steps; // ${c.halves}
}

function sum(arr) {
  let total = 0;
  for (const x of arr) total += x; // ${c.eachOnce}  //#on
  return total;
}

function rounds(arr) {
  // ${c.roundsEach}
  for (const x of arr) {                          //#onlogn
    for (let j = 1; j < arr.length; j *= 2) {}    //#onlogn
  }
}

function allPairs(arr) {
  for (const a of arr) {                          //#on2
    for (const b of arr) {} // ${c.everyPair}  //#on2
  }
}`;

const estimate = `// ${c.perSecond}
const STEPS_PER_SECOND = 1e9;

const steps = {
  "O(1)": 1,                                   //#o1
  "O(log n)": Math.floor(Math.log2(n)),        //#ologn
  "O(n)": n,                                   //#on
  "O(n log n)": n * Math.ceil(Math.log2(n)),   //#onlogn
  "O(n²)": n * n,                              //#on2
};
const seconds = steps[shape] / STEPS_PER_SECOND;`;

const measure = `// ${c.dupPairs}
for (let i = 0; i < arr.length; i++)          //#pairs
  for (let j = i + 1; j < arr.length; j++)    //#pairs
    if (arr[i] === arr[j]) return true;       //#pairs

// ${c.minMax}
for (const x of arr) min = Math.min(min, x);  //#twoPasses
for (const x of arr) max = Math.max(max, x);  //#twoPasses

// ${c.dupSet}
const seen = new Set();
for (const x of arr) {                        //#set
  if (seen.has(x)) return true;               //#set
  seen.add(x);                                //#set
}`;

  return { shapes, estimate, measure };
};
