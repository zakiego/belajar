// A circuit breaker state machine and the math of an outage. No DOM, no timers: time moves only when told.

export type State = "closed" | "open" | "half-open";

export const TIMEOUT_S = 2;
export const OK_S = 0.08;
export const COOLDOWN_S = 20;

export type Breaker = {
  state: State;
  // failures in a row while closed
  failures: number;
  threshold: number;
  openedAt: number;
  now: number;
};

export const newBreaker = (threshold = 3): Breaker => ({ state: "closed", failures: 0, threshold, openedAt: 0, now: 0 });

export type Result = "ok" | "fail" | "fast" | "trial-ok" | "trial-fail";
export type Call = { result: Result; ms: number; tripped: boolean; state: State };

export function call(b: Breaker, healthy: boolean): Call {
  if (b.state === "open") return { result: "fast", ms: 0, tripped: false, state: b.state };

  if (b.state === "half-open") {
    // One trial call decides: close on success, open again on failure
    if (healthy) {
      b.now += OK_S;
      b.state = "closed";
      b.failures = 0;
      return { result: "trial-ok", ms: OK_S * 1000, tripped: false, state: b.state };
    }
    b.now += TIMEOUT_S;
    b.state = "open";
    b.openedAt = b.now;
    return { result: "trial-fail", ms: TIMEOUT_S * 1000, tripped: true, state: b.state };
  }

  if (healthy) {
    b.now += OK_S;
    b.failures = 0;
    return { result: "ok", ms: OK_S * 1000, tripped: false, state: b.state };
  }
  b.now += TIMEOUT_S;
  b.failures += 1;
  const tripped = b.failures >= b.threshold;
  if (tripped) {
    b.state = "open";
    b.openedAt = b.now;
  }
  return { result: "fail", ms: TIMEOUT_S * 1000, tripped, state: b.state };
}

// Let time pass. An open breaker turns half-open once its cooldown is over.
export function wait(b: Breaker, seconds: number) {
  b.now += seconds;
  if (b.state === "open" && b.now - b.openedAt >= COOLDOWN_S) {
    b.state = "half-open";
    return true;
  }
  return false;
}

export const cooldownLeft = (b: Breaker) => (b.state === "open" ? Math.max(0, COOLDOWN_S - (b.now - b.openedAt)) : 0);

/* ---------- An outage, by Little's law: busy workers = arrival rate × time each one is held ---------- */

export const POOL = 64;
export const FAST_S = 0.001;

export type Outage = { busy: number; exhausted: boolean; pageWait: number; trippedAfter: number | null };

export function outage(rps: number, timeout: number, breaker: boolean, threshold = 5): Outage {
  if (!breaker) {
    const busy = rps * timeout;
    return { busy, exhausted: busy > POOL, pageWait: timeout, trippedAfter: null };
  }
  // Open: every call fails fast, plus one trial call per cooldown that waits out the timeout.
  // It trips when the threshold-th failing call times out.
  const busy = rps * FAST_S + timeout / COOLDOWN_S;
  return { busy, exhausted: busy > POOL, pageWait: FAST_S, trippedAfter: (threshold - 1) / rps + timeout };
}
