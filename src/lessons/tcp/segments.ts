// A tiny model of TCP's byte numbering: split data into segments and track what the receiver holds.
import { esc } from "../../kit/util";

export const MSS = 4;
export const ISN = 1000;

export type Seg = { n: number; seq: number; len: number; text: string };

const enc = new TextEncoder();
const dec = new TextDecoder();

export const byteLength = (text: string) => enc.encode(text).length;

// The first data byte is ISN + 1, and every later byte counts up from there.
export function split(text: string, mss = MSS, isn = ISN): Seg[] {
  const bytes = enc.encode(text);
  const segs: Seg[] = [];
  for (let off = 0; off < bytes.length; off += mss) {
    const part = bytes.subarray(off, off + mss);
    segs.push({ n: segs.length + 1, seq: isn + 1 + off, len: part.length, text: dec.decode(part) });
  }
  return segs;
}

export const endSeq = (segs: Seg[]) => (segs.length ? segs.at(-1)!.seq + segs.at(-1)!.len : ISN + 1);

// Index of the first segment the receiver still lacks, or segs.length when it has them all.
export const firstMissing = (segs: Seg[], got: Set<number>) => {
  const i = segs.findIndex((_, k) => !got.has(k));
  return i < 0 ? segs.length : i;
};

// The cumulative ACK: the number of the next byte the receiver needs.
export const ackFor = (segs: Seg[], got: Set<number>) => {
  const i = firstMissing(segs, got);
  return i < segs.length ? segs[i].seq : endSeq(segs);
};

// Spaces drawn as a muted dot so a segment like "o wo" stays readable.
export const showData = (text: string) =>
  text
    .split(" ")
    .map((s) => esc(s))
    .join(`<span class="sp">·</span>`);

// A random 32-bit initial sequence number, kept clear of the wrap so x + 1 reads simply.
export const randomSeq = () => crypto.getRandomValues(new Uint32Array(1))[0] % 4_000_000_000;
