// Flag evaluation, the way flag services do it: a kill switch, a targeting rule,
// then a percentage rollout with a stable hash bucket per user. No DOM.

const enc = new TextEncoder();

// MurmurHash3, x86 32-bit. Unleash buckets users with this same hash.
export function murmur3(key: string, seed = 0) {
  const data = enc.encode(key);
  const c1 = 0xcc9e2d51;
  const c2 = 0x1b873593;
  const mix = (k: number) => {
    k = Math.imul(k, c1);
    k = (k << 15) | (k >>> 17);
    return Math.imul(k, c2);
  };
  let h = seed >>> 0;
  const tail = data.length & ~3;
  for (let i = 0; i < tail; i += 4) {
    h ^= mix(data[i] | (data[i + 1] << 8) | (data[i + 2] << 16) | (data[i + 3] << 24));
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  let k = 0;
  const rest = data.length & 3;
  if (rest === 3) k ^= data[tail + 2] << 16;
  if (rest >= 2) k ^= data[tail + 1] << 8;
  if (rest >= 1) {
    k ^= data[tail];
    h ^= mix(k);
  }
  h ^= data.length;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// 0 to 99. The flag key is part of the input, so each flag slices users differently.
export const bucket = (flag: string, userId: string) => murmur3(`${flag}:${userId}`) % 100;

export type Flag = { key: string; enabled: boolean; groups: string[]; rollout: number };
export type User = { id: string; group?: string };
export type Reason = "off" | "group" | "rollout-in" | "rollout-out";

export function evaluate(flag: Flag, user: User): { on: boolean; reason: Reason; bucket: number } {
  const b = bucket(flag.key, user.id);
  if (!flag.enabled) return { on: false, reason: "off", bucket: b };
  if (user.group && flag.groups.includes(user.group)) return { on: true, reason: "group", bucket: b };
  return b < flag.rollout ? { on: true, reason: "rollout-in", bucket: b } : { on: false, reason: "rollout-out", bucket: b };
}

export const hex = (n: number) => `0x${n.toString(16).padStart(8, "0")}`;
