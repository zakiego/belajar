// Real closures for the demos. No DOM: main.ts only draws what these return.

export type Counter = { inc: () => number; peek: () => number };

// count inside: every call to makeCounter gets its own binding.
export function makeCounter(): Counter {
  let count = 0;
  return {
    inc: () => {
      count += 1;
      return count;
    },
    peek: () => count,
  };
}

// count outside: one binding at module level, shared by every counter.
let sharedCount = 0;
export function makeSharedCounter(): Counter {
  return {
    inc: () => {
      sharedCount += 1;
      return sharedCount;
    },
    peek: () => sharedCount,
  };
}
export const resetSharedCount = () => {
  sharedCount = 0;
};

export type Decl = "var" | "let";

// Runs the loop for real and resolves with what each callback printed, in order.
export function runLoop(decl: Decl, n: number): Promise<number[]> {
  const printed: number[] = [];
  if (decl === "var") {
    for (var i = 0; i < n; i++) setTimeout(() => printed.push(i));
  } else {
    for (let j = 0; j < n; j++) setTimeout(() => printed.push(j));
  }
  // queued after the loop's timers, so it fires once they all ran
  return new Promise((resolve) => setTimeout(() => resolve(printed), 20));
}
