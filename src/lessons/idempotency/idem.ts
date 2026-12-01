// A payments API with an idempotency key store, run right here. No DOM, no network.

// FNV-1a, 32 bit, as hex. Enough to tell two request bodies apart.
export function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// A version 4 UUID from the browser's random source, the usual shape of an idempotency key.
export function uuid4() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const bodyOf = (amount: number) => JSON.stringify({ amount: amount * 100, currency: "usd" });

export type Charge = { id: string; amount: number };
export type Response = { status: number; text: string; charge?: Charge; replayed?: boolean };
export type Rec = { key: string; hash: string; state: "processing" | "done"; response?: Response };

export type Api = { keys: Map<string, Rec>; ledger: Charge[] };
export const newApi = (): Api => ({ keys: new Map(), ledger: [] });

export type Outcome = "nokey" | "new" | "replay" | "conflict" | "mismatch";

function charge(api: Api, amount: number): Response {
  const c = { id: `ch_${hash(`${api.ledger.length}:${amount}:${Date.now()}`)}`, amount };
  api.ledger.push(c);
  return { status: 201, text: "Created", charge: c };
}

// The checks a request goes through before it may charge. `begin` returns the record
// it locked, so a caller can finish it later and let a second request arrive in between.
export function begin(api: Api, key: string, amount: number): { outcome: Outcome; response?: Response; rec?: Rec } {
  if (!key) return { outcome: "nokey", response: charge(api, amount) };
  const h = hash(bodyOf(amount));
  const rec = api.keys.get(key);
  if (rec && rec.hash !== h) return { outcome: "mismatch", response: { status: 422, text: "Unprocessable Content" } };
  if (rec && rec.state === "processing") return { outcome: "conflict", response: { status: 409, text: "Conflict" } };
  if (rec) return { outcome: "replay", response: { ...rec.response!, replayed: true } };
  const fresh: Rec = { key, hash: h, state: "processing" };
  api.keys.set(key, fresh);
  return { outcome: "new", rec: fresh };
}

export function finish(api: Api, rec: Rec, amount: number): Response {
  const response = charge(api, amount);
  rec.state = "done";
  rec.response = response;
  return response;
}

export function send(api: Api, key: string, amount: number) {
  const b = begin(api, key, amount);
  if (b.outcome === "new") return { outcome: b.outcome, response: finish(api, b.rec!, amount) };
  return { outcome: b.outcome, response: b.response! };
}

/* ---------- Which requests are safe to repeat ---------- */

export type Op = "put" | "post" | "delete" | "keyed";

export type Sent = { status: string; replayed: boolean; qty: number | null };

// Send one cart request `times` times, starting with qty 1 in the cart.
// Returns what each send answered and the qty after it (null once the item is gone).
export function repeat(op: Op, times: number): Sent[] {
  let qty: number | null = 1;
  let seen = false;
  const out: Sent[] = [];
  for (let k = 0; k < times; k++) {
    let status = "200 OK";
    let replayed = false;
    if (op === "put") {
      qty = 2;
    } else if (op === "post") {
      qty = (qty ?? 0) + 1;
    } else if (op === "delete") {
      status = qty === null ? "404 Not Found" : "204 No Content";
      qty = null;
    } else if (seen) {
      replayed = true;
    } else {
      qty = (qty ?? 0) + 1;
      seen = true;
    }
    out.push({ status, replayed, qty });
  }
  return out;
}
