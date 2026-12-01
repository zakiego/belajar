// The numbers behind connection setup, a pool under a burst, and max_connections. No DOM here.

/* What a fresh PostgreSQL connection costs, in network round trips */
export type Phase = "tcp" | "tls" | "auth" | "query";
export const ROUND_TRIPS: Record<Phase, number> = {
  tcp: 1, // SYN, SYN-ACK. The ACK rides along with the next message.
  tls: 2, // SSLRequest and its 'S', then the TLS 1.3 handshake
  auth: 3, // StartupMessage, then two SCRAM-SHA-256 exchanges
  query: 1,
};
export const RTT_MS = 10;

/* A burst of requests against a pool */
export type Slot = { id: number; start: number; end: number; wait: number; slot: number; timedOut: boolean };

// Every request arrives at t = 0 and queues in order. A request that would wait past
// `timeout` gives up instead. Requests behind it wait even longer, so they give up too.
export function schedule(size: number, requests: number, queryMs: number, timeout: number): Slot[] {
  return Array.from({ length: requests }, (_, i) => {
    const start = Math.floor(i / size) * queryMs;
    const timedOut = start > timeout;
    return { id: i + 1, start, end: start + queryMs, wait: timedOut ? timeout : start, slot: i % size, timedOut };
  });
}

export type ReqState = "waiting" | "running" | "done" | "failed";
export function stateAt(r: Slot, t: number, timeout: number): ReqState {
  if (r.timedOut) return t >= timeout ? "failed" : "waiting";
  if (t < r.start) return "waiting";
  return t < r.end ? "running" : "done";
}

/* Many app servers against one database */
export const MAX_CONNECTIONS = 100;
export const RESERVED = 3; // superuser_reserved_connections
export const BOUNCER_POOL = 20; // PgBouncer default_pool_size

export function connections(servers: number, poolSize: number, bouncer: boolean) {
  const clients = servers * poolSize;
  const wanted = bouncer ? Math.min(clients, BOUNCER_POOL) : clients;
  const open = Math.min(wanted, MAX_CONNECTIONS - RESERVED);
  return { clients, wanted, open, refused: wanted - open };
}
