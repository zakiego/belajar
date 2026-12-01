// Shard routing: range and hash, and what moves when the shard count changes. No DOM here.

export type Scheme = "range" | "hash";

// MurmurHash3's 32-bit finalizer: spreads neighbouring ids far apart.
export function mix(n: number) {
  let h = n | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export const hex = (h: number) => h.toString(16).padStart(8, "0");

// Range sharding: 50 ids per shard, and the last shard takes everything above.
export const RANGE = 50;
export const rangeShard = (id: number, n: number) => Math.min(Math.floor((id - 1) / RANGE), n - 1);
export const hashShard = (id: number, n: number) => mix(id) % n;
export const shardOf = (scheme: Scheme, id: number, n: number) => (scheme === "hash" ? hashShard(id, n) : rangeShard(id, n));

export function counts(scheme: Scheme, ids: number[], n: number) {
  const c = Array.from({ length: n }, () => 0);
  for (const id of ids) c[shardOf(scheme, id, n)]++;
  return c;
}

// Rows that live on a different shard once the count goes from `from` to `to`.
export const moved = (scheme: Scheme, ids: number[], from: number, to: number) =>
  ids.filter((id) => shardOf(scheme, id, from) !== shardOf(scheme, id, to)).length;

/* The walk-through table: users, sharded by hash(user_id) % 3 */
export type User = { id: number; name: string };
export const SHARDS = 3;
export const SEED: User[] = [
  { id: 3, name: "Ana" },
  { id: 12, name: "Dewi" },
  { id: 25, name: "Budi" },
  { id: 41, name: "Citra" },
  { id: 58, name: "Dewi" },
  { id: 77, name: "Eko" },
];

/* Queries against 4 shards, and how long each shard takes to answer */
export type Query = "key" | "name" | "top" | "join";
export const SHARD_MS = [12, 9, 31, 11];
export const MERGE_MS = 2;

export function plan(q: Query, key = 7) {
  const n = SHARD_MS.length;
  const single = q === "key" || q === "join";
  const shards = single ? [hashShard(key, n)] : Array.from({ length: n }, (_, i) => i);
  const slowest = Math.max(...shards.map((s) => SHARD_MS[s]));
  // A single-shard query needs no merge step at the router
  return { shards, ms: slowest + (single ? 0 : MERGE_MS), single };
}
