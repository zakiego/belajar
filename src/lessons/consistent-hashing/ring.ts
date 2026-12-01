// A hash ring and plain modulo hashing, side by side. No DOM.

const RING = 2 ** 32;

// The four servers in the first two demos. Picked so their spots spread out well on the ring.
export const SERVERS = ["kv-a", "kv-b", "kv-c", "kv-d"];

// FNV-1a over the UTF-16 code units, then MurmurHash3's finalizer so similar names
// ("user:1", "user:2") spread over the whole ring instead of bunching up.
export function hash32(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export const hex = (h: number) => `0x${h.toString(16).padStart(8, "0")}`;
// Where on the ring a hash sits, as a share of the full circle (0 to 1)
export const turn = (h: number) => h / RING;

export type Point = { server: string; pos: number };

// Every server sits at `vnodes` spots, one per "name#i" hash. Sorted by position.
export function buildRing(servers: string[], vnodes = 1): Point[] {
  const pts: Point[] = [];
  for (const s of servers) for (let i = 0; i < vnodes; i++) pts.push({ server: s, pos: hash32(vnodes === 1 ? s : `${s}#${i}`) });
  return pts.sort((a, b) => a.pos - b.pos);
}

// Walk clockwise from the key's hash to the first server spot, wrapping past the top.
export function ringOwner(ring: Point[], h: number): Point | null {
  if (!ring.length) return null;
  let lo = 0;
  let hi = ring.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ring[mid].pos < h) lo = mid + 1;
    else hi = mid;
  }
  return ring[lo === ring.length ? 0 : lo];
}

export const modOwner = (servers: string[], h: number) => (servers.length ? servers[h % servers.length] : null);

export const KEYS = (n: number) => Array.from({ length: n }, (_, k) => `user:${k + 1}`);

export type Move = { key: string; before: string | null; after: string | null; moved: boolean };

export function compare(keys: string[], before: string[], after: string[], vnodes: number) {
  const rb = buildRing(before, vnodes);
  const ra = buildRing(after, vnodes);
  const ring: Move[] = [];
  const mod: Move[] = [];
  for (const key of keys) {
    const h = hash32(key);
    const b1 = ringOwner(rb, h)?.server ?? null;
    const a1 = ringOwner(ra, h)?.server ?? null;
    ring.push({ key, before: b1, after: a1, moved: b1 !== a1 });
    const b2 = modOwner(before, h);
    const a2 = modOwner(after, h);
    mod.push({ key, before: b2, after: a2, moved: b2 !== a2 });
  }
  return { ring, mod };
}

// How many keys each server holds on the ring
export function loads(keys: string[], servers: string[], vnodes: number) {
  const ring = buildRing(servers, vnodes);
  const count = new Map(servers.map((s) => [s, 0]));
  for (const key of keys) {
    const o = ringOwner(ring, hash32(key));
    if (o) count.set(o.server, (count.get(o.server) ?? 0) + 1);
  }
  return count;
}
