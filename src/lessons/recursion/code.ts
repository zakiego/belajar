// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { RecursionCopy } from "./copy";

export const samples = (c: RecursionCopy["code"]) => {

const factorial = `function factorial(n) {
  if (n <= 1) return 1; // ${c.stopsHere}  //#base
  // ${c.pauses}
  const rest = factorial(n - 1);                 //#call
  return n * rest;                               //#ret
}

const answer = factorial(4);                     //#start,done`;

const countdown = `function countdown(n) {
  if (n <= 0) return 0;              //#le
  if (n === 0) return 0;             //#eq
  return 1 + countdown(n - step);    //#call
}`;

const sumTo = `function sumTo(n) {
  if (n <= 0) return 0;                 //#rec
  // ${c.oneFramePer}
  return n + sumTo(n - 1);              //#rec,deep
}

function sumToLoop(n) {
  let total = 0; // ${c.noNewFrames}  //#loop
  for (let k = 1; k <= n; k++) total += k;  //#loop
  return total;                         //#loop
}`;

  return { factorial, countdown, sumTo };
};
