// Base64 by hand, one 3-byte group at a time, so each step can be drawn. No DOM.

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export const URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export type Group = {
  bytes: number[]; // 1 to 3 input bytes
  sextets: number[]; // 2 to 4 six-bit values
  chars: string[]; // the alphabet letters for them
  pad: number; // how many "=" follow
};

export function groups(bytes: Uint8Array | number[], url = false): Group[] {
  const abc = url ? URL_ALPHABET : ALPHABET;
  const out: Group[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const chunk = Array.from(bytes.slice(i, i + 3));
    const n = ((chunk[0] ?? 0) << 16) | ((chunk[1] ?? 0) << 8) | (chunk[2] ?? 0);
    // 1 byte = 8 bits needs 2 sextets, 2 bytes = 16 bits needs 3, 3 bytes = 24 bits needs 4
    const count = chunk.length + 1;
    const sextets = [18, 12, 6, 0].slice(0, count).map((s) => (n >> s) & 63);
    out.push({ bytes: chunk, sextets, chars: sextets.map((v) => abc[v]), pad: 4 - count });
  }
  return out;
}

// Standard base64 keeps the "=" padding. base64url swaps + and / for - and _ and usually drops it.
export function encode(bytes: Uint8Array | number[], url = false) {
  return groups(bytes, url)
    .map((g) => g.chars.join("") + (url ? "" : "=".repeat(g.pad)))
    .join("");
}

export function decode(text: string, url = false): number[] | null {
  const abc = url ? URL_ALPHABET : ALPHABET;
  const clean = text.replace(/=+$/, "");
  if (clean.length % 4 === 1) return null;
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = abc.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return out;
}

export const utf8 = (text: string) => new TextEncoder().encode(text);
export const bin = (v: number, width: number) => v.toString(2).padStart(width, "0");
export const hex = (b: number) => b.toString(16).toUpperCase().padStart(2, "0");

// The browser's own encoder, to check ours against. btoa wants one char per byte.
export const browserBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

// Encoded length for n bytes: 4 chars per started group of 3.
export const encodedLength = (n: number, url = false) => (url ? Math.ceil((n * 4) / 3) : Math.ceil(n / 3) * 4);

// A reset token whose standard encoding happens to contain "+" and "/".
export const TOKEN = [0xfb, 0xc1, 0x9a, 0x07, 0xff, 0x52, 0xd4, 0x8b, 0x6f, 0xfe, 0x11];
