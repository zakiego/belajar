// A tiny queue with SQS-style rules: receive hides a message for a while, ack deletes it,
// and a message received too many times goes to a dead-letter queue. No DOM here.

export const VISIBILITY = 30;
export const MAX_RECEIVES = 3;

export type Msg = { id: number; poison: boolean; receives: number; visibleAt: number };

export type Queue = {
  now: number;
  seq: number;
  msgs: Msg[];
  dlq: Msg[];
  done: number;
  // The one message our single worker is holding, if any
  holding: Msg | null;
};

export const newQueue = (): Queue => ({ now: 0, seq: 0, msgs: [], dlq: [], done: 0, holding: null });

export const isVisible = (q: Queue, m: Msg) => m.visibleAt <= q.now;

export const bodyOf = (m: Msg) => (m.poison ? `{"order":${m.id},"total":` : `{"order":${m.id},"total":20}`);

export function publish(q: Queue, poison: boolean): Msg {
  const m = { id: ++q.seq, poison, receives: 0, visibleAt: q.now };
  q.msgs.push(m);
  return m;
}

export type Received =
  | { kind: "empty"; dead: Msg[] }
  | { kind: "got"; msg: Msg; dead: Msg[] }
  | { kind: "threw"; msg: Msg; dead: Msg[] };

// Hand the oldest visible message to the worker. One that was already received
// MAX_RECEIVES times moves to the dead-letter queue instead, and we look further.
export function receive(q: Queue): Received {
  const dead: Msg[] = [];
  for (;;) {
    const m = q.msgs.find((x) => isVisible(q, x));
    if (!m) return { kind: "empty", dead };
    if (m.receives >= MAX_RECEIVES) {
      q.msgs = q.msgs.filter((x) => x !== m);
      q.dlq.push(m);
      dead.push(m);
      continue;
    }
    m.receives += 1;
    m.visibleAt = q.now + VISIBILITY;
    // A broken body makes the handler throw, so the worker lets go without an ack
    if (m.poison) return { kind: "threw", msg: m, dead };
    q.holding = m;
    return { kind: "got", msg: m, dead };
  }
}

export function ack(q: Queue) {
  const m = q.holding;
  if (!m) return null;
  q.msgs = q.msgs.filter((x) => x !== m);
  q.done += 1;
  q.holding = null;
  return m;
}

// The worker dies. The queue doesn't know, so the message just stays hidden until its timeout.
export function crash(q: Queue) {
  const m = q.holding;
  q.holding = null;
  return m;
}

// Move the clock. Returns how many hidden messages came back into view.
export function wait(q: Queue, seconds: number) {
  const hidden = q.msgs.filter((m) => !isVisible(q, m));
  q.now += seconds;
  return hidden.filter((m) => isVisible(q, m)).length;
}

/* ---------- Backlog: a minute of traffic, second by second ---------- */

export const PER_WORKER = 4;
export const SECONDS = 60;
export const SPIKE_FROM = 10;
export const SPIKE_TO = 20;
export const SPIKE_X = 4;

export type Backlog = {
  depth: number[];
  peak: number;
  // seconds the unluckiest message waited in line
  longestWait: number;
  // second the queue was empty again after the spike, or null
  drainedAt: number | null;
  keepsUp: boolean;
};

export function backlog(rate: number, workers: number, spike: boolean): Backlog {
  const capacity = workers * PER_WORKER;
  const depth: number[] = [];
  let d = 0;
  let peak = 0;
  let longestWait = 0;
  let drainedAt: number | null = null;
  for (let t = 0; t < SECONDS; t++) {
    const inSpike = spike && t >= SPIKE_FROM && t < SPIKE_TO;
    const arrived = rate * (inSpike ? SPIKE_X : 1);
    // A message that joins behind `d` others waits until the workers clear them
    if (arrived && capacity) longestWait = Math.max(longestWait, Math.ceil((d + arrived) / capacity) - 1);
    d += arrived;
    d -= Math.min(d, capacity);
    depth.push(d);
    peak = Math.max(peak, d);
    if (spike && drainedAt === null && t >= SPIKE_TO - 1 && d === 0 && peak > 0) drainedAt = t + 1;
  }
  return { depth, peak, longestWait, drainedAt, keepsUp: rate <= capacity };
}
