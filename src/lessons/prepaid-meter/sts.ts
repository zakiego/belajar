// A small model of an STS prepaid token (IEC 62055-41), shared by the prepaid-meter and meter-keys lessons.
// The field sizes, the CRC-16 and the 66 bits to 20 digits step follow the standard. Two things don't:
// the cipher is a toy 16-round Feistel network (real meters run STA, which is DES based, or MISTY1),
// and the 2 class bits sit in front of the block instead of being transposed into it.
// Pure logic, no DOM, so both lessons and their tests can use it.

export const MASK64 = (1n << 64n) - 1n;
export const MAX_TOKEN = 1n << 66n;
export const TID_BITS = 24;
export const TID_MAX = 2 ** TID_BITS - 1;
export const MINUTE = 60_000;

// Token IDs count minutes from a base date. KRN 1 meters counted from 1993, KRN 2 meters count from 2014.
export const BASE_1993 = Date.UTC(1993, 0, 1);
export const BASE_2014 = Date.UTC(2014, 0, 1);

export type Fields = {
  cls: number; // 2 bits: 0 is a credit token
  sub: number; // 4 bits: 0 is electricity
  rnd: number; // 4 bits: random, so two tokens with the same amount and minute still differ
  tid: number; // 24 bits: minutes since the base date
  amount: number; // 16 bits: tenths of a kWh in this model
};

export type Bits = { name: keyof Fields | "crc"; bits: number; value: number };

// CRC-16 as STS uses it (the Modbus variant: polynomial 0x8005, reflected, starts at 0xFFFF).
export function crc16(bytes: number[]) {
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}

const bytesOf = (n: bigint, count: number) => {
  const out: number[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(Number((n >> BigInt(i * 8)) & 0xffn));
  return out;
};

// The 48 data bits after the class: subclass, random, TID, amount.
const data48 = (f: Fields) => (BigInt(f.sub) << 44n) | (BigInt(f.rnd) << 40n) | (BigInt(f.tid) << 16n) | BigInt(f.amount);

// The CRC covers the class too, so a token can't be moved to another class without breaking it.
export const crcOf = (f: Fields) => crc16(bytesOf((BigInt(f.cls) << 48n) | data48(f), 7));

// The 64-bit block that gets encrypted: 48 data bits, then the CRC.
export const blockOf = (f: Fields) => (data48(f) << 16n) | BigInt(crcOf(f));

export function fieldsOf(cls: number, block: bigint) {
  const fields: Fields = {
    cls,
    sub: Number((block >> 60n) & 0xfn),
    rnd: Number((block >> 56n) & 0xfn),
    tid: Number((block >> 32n) & 0xffffffn),
    amount: Number((block >> 16n) & 0xffffn),
  };
  return { fields, crc: Number(block & 0xffffn) };
}

// The layout in the order the bits sit, for drawing.
export const layout = (f: Fields, crc = crcOf(f)): Bits[] => [
  { name: "cls", bits: 2, value: f.cls },
  { name: "sub", bits: 4, value: f.sub },
  { name: "rnd", bits: 4, value: f.rnd },
  { name: "tid", bits: 24, value: f.tid },
  { name: "amount", bits: 16, value: f.amount },
  { name: "crc", bits: 16, value: crc },
];

/* ---------- Toy cipher: a 64-bit Feistel network ---------- */

// A 32-bit integer hash (lowbias32). It's the round function, not a real cipher primitive.
const mix = (x: number) => {
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
};

const ROUNDS = 16;

function roundKeys(key: bigint) {
  let hi = Number(key >> 32n) >>> 0;
  let lo = Number(key & 0xffffffffn) >>> 0;
  const keys: number[] = [];
  for (let i = 0; i < ROUNDS; i++) {
    hi = mix(hi ^ Math.imul(lo, 0x9e3779b1) ^ i);
    lo = mix((lo + hi) >>> 0);
    keys.push((hi ^ lo) >>> 0);
  }
  return keys;
}

const join = (l: number, r: number) => (BigInt(l >>> 0) << 32n) | BigInt(r >>> 0);

export function encrypt(block: bigint, key: bigint) {
  let l = Number(block >> 32n) >>> 0;
  let r = Number(block & 0xffffffffn) >>> 0;
  for (const k of roundKeys(key)) [l, r] = [r, (l ^ mix((r ^ k) >>> 0)) >>> 0];
  return join(l, r);
}

export function decrypt(block: bigint, key: bigint) {
  let l = Number(block >> 32n) >>> 0;
  let r = Number(block & 0xffffffffn) >>> 0;
  for (const k of roundKeys(key).reverse()) [l, r] = [(r ^ mix((l ^ k) >>> 0)) >>> 0, l];
  return join(l, r);
}

/* ---------- Keys ---------- */

// The decoder key of one meter comes from the utility's vending key and the meter number,
// the same shape as STS's DKGA02: encrypt the meter's number with the vending key, then XOR.
// So the vending side never stores a key per meter, and one meter's key says nothing about another's.
export const deriveKey = (vendingKey: bigint, meter: string) => {
  const pan = BigInt(meter.replace(/\D/g, "") || "0") & MASK64;
  return (encrypt(pan, vendingKey) ^ pan) & MASK64;
};

export const randomKey = () => {
  const b = crypto.getRandomValues(new Uint32Array(2));
  return join(b[0], b[1]);
};

/* ---------- 20 digits ---------- */

export const tokenOf = (cls: number, cipher: bigint) => ((BigInt(cls) << 64n) | cipher).toString().padStart(20, "0");

export const groups = (digits: string) => digits.replace(/(\d{4})(?=\d)/g, "$1 ");

export function build(f: Fields, key: bigint) {
  const block = blockOf(f);
  const cipher = encrypt(block, key);
  return { block, cipher, crc: crcOf(f), token: tokenOf(f.cls, cipher) };
}

export type Decoded =
  | { ok: false; reason: "length" | "range" }
  | { ok: boolean; reason: "crc" | null; cls: number; cipher: bigint; block: bigint; fields: Fields; crc: number; want: number };

// What the meter does with 20 typed digits, before it looks at its TID memory.
export function decode(digits: string, key: bigint): Decoded {
  const clean = digits.replace(/\D/g, "");
  if (clean.length !== 20) return { ok: false, reason: "length" };
  const value = BigInt(clean);
  if (value >= MAX_TOKEN) return { ok: false, reason: "range" };
  const cls = Number(value >> 64n);
  const cipher = value & MASK64;
  const block = decrypt(cipher, key);
  const { fields, crc } = fieldsOf(cls, block);
  const want = crcOf(fields);
  return { ok: crc === want, reason: crc === want ? null : "crc", cls, cipher, block, fields, crc, want };
}

/* ---------- Amount and TID ---------- */

// Real STS packs 2 exponent bits and a 14-bit mantissa. Exponent 0 means tenths of a unit, which is all the demos need.
export const amountOf = (kwh: number) => Math.min(0x3fff, Math.round(kwh * 10));
export const kwhOf = (amount: number) => (amount & 0x3fff) / 10;

export const tidAt = (ms: number, base = BASE_2014) => Math.floor((ms - base) / MINUTE);
export const dateOfTid = (tid: number, base = BASE_2014) => new Date(base + tid * MINUTE);
// The first minute a 24-bit counter can't hold.
export const rolloverOf = (base: number) => new Date(base + 2 ** TID_BITS * MINUTE);

export const bin = (n: number | bigint, width: number) => n.toString(2).padStart(width, "0");
export const hex = (n: number | bigint, width: number) => n.toString(16).toUpperCase().padStart(width, "0");

/* ---------- A meter ---------- */

export type Entry =
  | { ok: true; kwh: number; decoded: Extract<Decoded, { cls: number }> }
  | { ok: false; reason: "length" | "range" | "crc" | "used" | "old" | "class"; decoded: Decoded };

// STS meters keep a short list of the TIDs they accepted (real ones hold dozens).
// A TID already in the list is a replay. One older than everything in a full list is too old to check, so it's refused too.
export class Meter {
  balance = 0;
  used: number[] = [];
  readonly key: bigint;
  readonly memory: number;
  constructor(key: bigint, memory = 4) {
    this.key = key;
    this.memory = memory;
  }

  enter(digits: string): Entry {
    const decoded = decode(digits, this.key);
    if (!("cls" in decoded)) return { ok: false, reason: decoded.reason, decoded };
    if (!decoded.ok) return { ok: false, reason: "crc", decoded };
    if (decoded.fields.cls !== 0 || decoded.fields.sub !== 0) return { ok: false, reason: "class", decoded };
    const tid = decoded.fields.tid;
    if (this.used.includes(tid)) return { ok: false, reason: "used", decoded };
    if (this.used.length >= this.memory && tid < Math.min(...this.used)) return { ok: false, reason: "old", decoded };
    this.used = [...this.used, tid].sort((a, b) => b - a).slice(0, this.memory);
    const kwh = kwhOf(decoded.fields.amount);
    this.balance = Math.round((this.balance + kwh) * 10) / 10;
    return { ok: true, kwh, decoded };
  }
}

// The vending side: one TID per token, never reused, even for two sales in the same minute.
export function vendor(vendingKey: bigint) {
  let last = -1;
  return (meter: string, kwh: number, now = Date.now()) => {
    const tid = Math.max(tidAt(now), last + 1) & TID_MAX;
    last = tid;
    const rnd = crypto.getRandomValues(new Uint8Array(1))[0] & 0xf;
    const fields: Fields = { cls: 0, sub: 0, rnd, tid, amount: amountOf(kwh) };
    return { fields, ...build(fields, deriveKey(vendingKey, meter)) };
  };
}
