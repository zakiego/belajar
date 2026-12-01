// The call stack of factorial(n), event by event, plus real recursive runs that can overflow. No DOM here.

export type FrameView = {
  n: number;
  // wait: paused on the call below it; base: hit n <= 1; ret: got `got` back and returns `value`
  kind: "wait" | "base" | "ret";
  got?: number;
  value?: number;
};

export type StackEvent = {
  kind: "call" | "base" | "return" | "done";
  n: number;
  value: number;
  // bottom of the stack first
  frames: FrameView[];
};

const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));

// factorial(n): n - 1 calls down, the base case, n - 1 returns up, then the empty stack.
export function factorialEvents(n: number): StackEvent[] {
  const events: StackEvent[] = [];
  const waiting = (from: number, to: number): FrameView[] => {
    const out: FrameView[] = [];
    for (let k = from; k >= to; k--) out.push({ n: k, kind: "wait" });
    return out;
  };
  for (let k = n; k >= 2; k--) events.push({ kind: "call", n: k, value: 0, frames: waiting(n, k) });
  events.push({ kind: "base", n: 1, value: 1, frames: [...waiting(n, 2), { n: 1, kind: "base", value: 1 }] });
  for (let k = 2; k <= n; k++) {
    events.push({ kind: "return", n: k, value: fact(k), frames: [...waiting(n, k + 1), { n: k, kind: "ret", got: fact(k - 1), value: fact(k) }] });
  }
  events.push({ kind: "done", n, value: fact(n), frames: [] });
  return events;
}

export type Base = "le" | "eq" | "none";

export type Run = { ok: boolean; depth: number; trail: number[]; error: string };

const TRAIL = 10;

// A real recursive countdown. Not a tail call (it adds 1 after the call returns), so no engine
// can optimize the frames away and a missing base case really does run out of stack.
export function countdown(start: number, base: Base, step: number): Run {
  const trail: number[] = [];
  let depth = 0;
  const go = (n: number, d: number): number => {
    if (d > depth) depth = d;
    if (trail.length < TRAIL) trail.push(n);
    if (base === "le" && n <= 0) return 0;
    if (base === "eq" && n === 0) return 0;
    return 1 + go(n - step, d + 1);
  };
  try {
    go(start, 1);
    return { ok: true, depth, trail, error: "" };
  } catch (e) {
    return { ok: false, depth, trail, error: errorText(e) };
  }
}

// sumTo(n) = n + sumTo(n - 1): one frame per number.
export function sumRecursive(n: number) {
  let depth = 0;
  const go = (k: number, d: number): number => {
    if (d > depth) depth = d;
    if (k <= 0) return 0;
    return k + go(k - 1, d + 1);
  };
  try {
    return { ok: true, value: go(n, 1), depth, error: "" };
  } catch (e) {
    return { ok: false, value: 0, depth, error: errorText(e) };
  }
}

// The same sum with a loop: one frame, whatever n is.
export function sumLoop(n: number) {
  let total = 0;
  for (let k = 1; k <= n; k++) total += k;
  return { ok: true, value: total, depth: 1, error: "" };
}

// How deep this browser lets sumTo go before it throws.
export const stackLimit = () => sumRecursive(1e9).depth;

const errorText = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));

// Slider position 0..40 to n, 10 to 100,000 on a log scale.
export const nAt = (v: number) => Math.round(10 ** (1 + v / 10));
