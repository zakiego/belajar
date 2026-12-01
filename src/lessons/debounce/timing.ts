// Debounce and throttle, written once and run two ways: on the real clock in the sandboxes,
// and on a virtual clock that replays a fixed run of keystrokes for the walk-through.

export type Clock = {
  now(): number;
  // Runs fn after ms. The returned function cancels it.
  after(ms: number, fn: () => void): () => void;
};

export const realClock: Clock = {
  now: () => performance.now(),
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};

// Runs fn once the calls stop for `wait` ms, with the newest arguments.
export function debounce<A extends unknown[]>(fn: (...args: A) => void, wait: number, clock: Clock = realClock) {
  let cancel: (() => void) | null = null;
  return (...args: A) => {
    cancel?.();
    cancel = clock.after(wait, () => {
      cancel = null;
      fn(...args);
    });
  };
}

// Runs fn at most once per `wait` ms: right away when the window is open, otherwise once when it
// closes, with the newest arguments. trailing: false drops the calls inside the window instead.
export function throttle<A extends unknown[]>(
  fn: (...args: A) => void,
  wait: number,
  { trailing = true, clock = realClock }: { trailing?: boolean; clock?: Clock } = {},
) {
  let last = -Infinity;
  let pending: A | null = null;
  let timer = false;
  return (...args: A) => {
    const left = wait - (clock.now() - last);
    if (left <= 0 && !timer) {
      last = clock.now();
      fn(...args);
      return;
    }
    if (!trailing) return;
    pending = args;
    if (timer) return;
    timer = true;
    clock.after(Math.max(0, left), () => {
      timer = false;
      last = clock.now();
      const a = pending!;
      pending = null;
      fn(...a);
    });
  };
}

// A timer as the virtual clock saw it: when it started, and when it fired or was cancelled.
export type Timer = { start: number; end: number; fired: boolean };

// A clock that only moves when told to, running every due timer in order on the way.
export function virtualClock() {
  let t = 0;
  const jobs: { at: number; fn: () => void; live: boolean; rec: Timer }[] = [];
  const timers: Timer[] = [];
  const clock: Clock = {
    now: () => t,
    after(ms, fn) {
      const rec: Timer = { start: t, end: t + ms, fired: false };
      const job = { at: t + ms, fn, live: true, rec };
      timers.push(rec);
      jobs.push(job);
      return () => {
        if (!job.live) return;
        job.live = false;
        rec.end = t;
      };
    },
  };
  function advance(to: number) {
    for (;;) {
      let next: (typeof jobs)[number] | null = null;
      for (const j of jobs) if (j.live && j.at <= to && (!next || j.at < next.at)) next = j;
      if (!next) break;
      next.live = false;
      next.rec.fired = true;
      t = next.at;
      next.fn();
    }
    t = to;
  }
  return { clock, advance, timers };
}

export type Key = { t: number; value: string };
export type Call = { t: number; value: string };
export type Mode = "raw" | "debounce" | "throttle";

// Types `keys` into a search handler wrapped by `mode`, and records every search call and timer.
export function replay(keys: Key[], mode: Mode, wait: number, until: number) {
  const { clock, advance, timers } = virtualClock();
  const calls: Call[] = [];
  const search = (value: string) => {
    calls.push({ t: clock.now(), value });
  };
  const handler = mode === "debounce" ? debounce(search, wait, clock) : mode === "throttle" ? throttle(search, wait, { clock }) : search;
  for (const k of keys) {
    advance(k.t);
    handler(k.value);
  }
  advance(until);
  return { calls, timers };
}

// Share of the events that never turned into a call, in whole percent.
export const saved = (calls: number, events: number) => (events ? Math.round((1 - calls / events) * 100) : 0);
