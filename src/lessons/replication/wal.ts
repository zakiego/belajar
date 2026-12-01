// WAL positions and the timing rules behind stale reads and failover. No DOM here.

// A PostgreSQL LSN is a 64-bit byte position in the WAL, printed as two hex halves: 0/3000148.
export const fmtLsn = (n: number) => `${Math.floor(n / 2 ** 32).toString(16).toUpperCase()}/${(n % 2 ** 32).toString(16).toUpperCase()}`;

export const LSN0 = 0x3000148;
// Rough sizes of the WAL records in the walk-through, header included.
export const INSERT_BYTES = 120;
export const UPDATE_BYTES = 96;

export type Route = "replica" | "primary" | "wait";

export type Read = {
  server: "primary" | "replica";
  // when the answer comes back, in ms after the write committed
  answeredAt: number;
  fresh: boolean;
};

// The app writes at t = 0 and reads `readAt` ms later. The replica applies the write `lag` ms after commit.
export function readAfterWrite(route: Route, lag: number, readAt: number): Read {
  if (route === "primary") return { server: "primary", answeredAt: readAt, fresh: true };
  if (route === "wait") return { server: "replica", answeredAt: Math.max(readAt, lag), fresh: true };
  return { server: "replica", answeredAt: readAt, fresh: readAt >= lag };
}

/* Failover: does a commit survive if the primary dies right after answering? */
export type Mode = "async" | "sync";
export const LOCAL_FLUSH_MS = 2;
export const ROUND_TRIP_MS = 8;

export function commitCost(mode: Mode) {
  // sync waits for the replica to flush the record and say so: one network round trip more
  const ms = mode === "sync" ? LOCAL_FLUSH_MS + ROUND_TRIP_MS : LOCAL_FLUSH_MS;
  return { ms, survives: mode === "sync" };
}
