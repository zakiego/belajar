// UTF-8 by hand, checked against the browser's own TextEncoder. No DOM.

const encoder = new TextEncoder();

export const utf8 = (text: string) => encoder.encode(text);

// How many bytes a code point takes, and the bit template it is poured into.
export const CLASSES = [
  { bytes: 1, max: 0x7f, bits: 7, template: ["0xxxxxxx"] },
  { bytes: 2, max: 0x7ff, bits: 11, template: ["110xxxxx", "10xxxxxx"] },
  { bytes: 3, max: 0xffff, bits: 16, template: ["1110xxxx", "10xxxxxx", "10xxxxxx"] },
  { bytes: 4, max: 0x10ffff, bits: 21, template: ["11110xxx", "10xxxxxx", "10xxxxxx", "10xxxxxx"] },
] as const;

export const classOf = (cp: number) => CLASSES.findIndex((c) => cp <= c.max);

// The same thing TextEncoder does for one code point, written out.
export function encodePoint(cp: number): number[] {
  if (cp <= 0x7f) return [cp];
  if (cp <= 0x7ff) return [0xc0 | (cp >> 6), 0x80 | (cp & 0x3f)];
  if (cp <= 0xffff) return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
  return [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
}

// Each byte of the template: its fixed marker bits, and which payload bits fill the x's.
export function fill(cp: number) {
  const c = CLASSES[classOf(cp)];
  const payload = cp.toString(2).padStart(c.bits, "0");
  let at = 0;
  return c.template.map((t) => {
    const marker = t.replace(/x/g, "");
    const n = t.length - marker.length;
    const bits = payload.slice(at, at + n);
    at += n;
    return { marker, bits, byte: parseInt(marker + bits, 2) };
  });
}

export const hex = (b: number) => b.toString(16).toUpperCase().padStart(2, "0");
export const uplus = (cp: number) => `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;

// What kind of byte this is, from its top bits alone. A decoder needs nothing else to find its place.
export type ByteRole = "ascii" | "lead" | "cont";
export const roleOf = (b: number): ByteRole => (b < 0x80 ? "ascii" : (b & 0xc0) === 0x80 ? "cont" : "lead");

// User-perceived characters (grapheme clusters), with their code points and bytes.
export type Cluster = { text: string; points: { cp: number; bytes: number[] }[]; units: number };

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

export function clusters(text: string): Cluster[] {
  const parts = segmenter ? [...segmenter.segment(text)].map((s) => s.segment) : [...text];
  return parts.map((p) => ({
    text: p,
    points: [...p].map((ch) => {
      const cp = ch.codePointAt(0)!;
      return { cp, bytes: encodePoint(cp) };
    }),
    units: p.length,
  }));
}

export function lengths(text: string) {
  return {
    graphemes: clusters(text).length,
    points: [...text].length,
    units: text.length,
    bytes: utf8(text).length,
  };
}

// Cut the UTF-8 bytes at n and decode them, the way a byte-limited column or buffer would.
export function cutBytes(text: string, n: number) {
  const bytes = utf8(text);
  const decoded = new TextDecoder().decode(bytes.slice(0, n));
  // A safe cut backs up past continuation bytes (10xxxxxx) to the start of a character.
  let safe = n;
  while (safe > 0 && safe < bytes.length && roleOf(bytes[safe]) === "cont") safe--;
  return { bytes, decoded, broken: decoded.includes("�"), safe, safeText: new TextDecoder().decode(bytes.slice(0, safe)) };
}

export const SAMPLES = {
  id: "Selamat pagi, Bu Ani",
  cafe: "café",
  jawa: "ꦗꦮ",
  wave: "👋🏽",
  family: "👨‍👩‍👧",
  flag: "🇮🇩",
} as const;

// The demo 3 text: one character of each length, then a skin tone that joins the emoji.
export const CUT_TEXT = "aé€👋🏽";

// Byte offsets where each user-perceived character ends.
export function clusterEnds(text: string) {
  const ends: number[] = [];
  let at = 0;
  for (const c of clusters(text)) {
    at += c.points.reduce((s, p) => s + p.bytes.length, 0);
    ends.push(at);
  }
  return ends;
}
