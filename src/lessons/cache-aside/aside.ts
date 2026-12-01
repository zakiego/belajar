// A cache-aside read path over a fake Redis and a fake database. No DOM, no network.

export const DB_MS = 38;
export const CACHE_MS = 0.4;
export const KEY = "product:42";

export type Entry = { price: number; expiresAt: number | null };

export type World = {
  now: number;
  dbPrice: number;
  cache: Entry | null;
  hits: number;
  misses: number;
  stale: number;
  dbReads: number;
};

export const newWorld = (): World => ({ now: 0, dbPrice: 20, cache: null, hits: 0, misses: 0, stale: 0, dbReads: 0 });

// Redis drops a key on its own once its TTL runs out
function expire(w: World) {
  if (w.cache && w.cache.expiresAt !== null && w.cache.expiresAt <= w.now) w.cache = null;
}

export const ttlLeft = (w: World) => (w.cache && w.cache.expiresAt !== null ? w.cache.expiresAt - w.now : null);

export type Read = { hit: boolean; price: number; ms: number; stale: boolean };

export function read(w: World, ttl: number | null): Read {
  expire(w);
  if (w.cache) {
    w.hits += 1;
    const stale = w.cache.price !== w.dbPrice;
    if (stale) w.stale += 1;
    return { hit: true, price: w.cache.price, ms: CACHE_MS, stale };
  }
  w.misses += 1;
  w.dbReads += 1;
  w.cache = { price: w.dbPrice, expiresAt: ttl === null ? null : w.now + ttl };
  return { hit: false, price: w.dbPrice, ms: DB_MS + CACHE_MS * 2, stale: false };
}

// Write to the database. With `invalidate`, also delete the cached copy.
export function write(w: World, price: number, invalidate: boolean) {
  expire(w);
  w.dbPrice = price;
  const had = w.cache !== null;
  if (invalidate) w.cache = null;
  return { deleted: invalidate && had };
}

export function tick(w: World, seconds: number) {
  const had = w.cache !== null;
  w.now += seconds;
  expire(w);
  return { expired: had && w.cache === null };
}

/* ---------- Stampede: many readers hit an expired hot key at once ---------- */

export const DB_LIMIT = 40;

export type Stampede = {
  dbQueries: number;
  waited: number;
  // the slowest reader, in ms
  slowest: number;
  overloaded: boolean;
};

// `n` requests for the same key arrive while it's missing. Without a lock each one queries
// the database. With a lock only the first does; the rest wait for it and then read the cache.
// The database runs DB_LIMIT queries at a time; past that, queries queue behind each other.
export function stampede(n: number, lock: boolean): Stampede {
  if (lock) return { dbQueries: 1, waited: n - 1, slowest: DB_MS + (n > 1 ? 5 : 0), overloaded: false };
  const rounds = Math.ceil(n / DB_LIMIT);
  return { dbQueries: n, waited: 0, slowest: rounds * DB_MS, overloaded: n > DB_LIMIT };
}
