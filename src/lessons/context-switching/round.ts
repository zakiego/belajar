// The arithmetic behind a round-robin core. Times in ms, the switch cost in µs.

export type Round = {
  // one full round: every task gets one slice, with a switch after each
  round: number;
  // share of the core spent switching instead of running tasks
  lost: number;
  // from the end of a task's slice to the start of its next one
  wait: number;
  switchesPerSec: number;
  // share of the core each task gets for real work
  perTask: number;
};

export function roundOf(slice: number, n: number, costUs: number): Round {
  const cost = costUs / 1000;
  return {
    round: n * (slice + cost),
    lost: cost / (slice + cost),
    wait: (n - 1) * slice + n * cost,
    switchesPerSec: 1000 / (slice + cost),
    perTask: slice / (n * (slice + cost)),
  };
}

// Past these, the status line warns. 2% of a core is real work thrown away,
// and around 50 ms people start to notice a delay after a key press.
export const LOST_LIMIT = 0.02;
export const WAIT_LIMIT = 50;
