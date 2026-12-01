// Real RFC 6238 TOTP: HMAC-SHA1 over the 30-second step number, then RFC 4226 dynamic truncation.
export type Bytes = Uint8Array<ArrayBuffer>;

export const STEP = 30;
export const DIGITS = 6;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array) {
  let out = "";
  let bits = 0;
  let value = 0;
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

// Spaces, lower case and trailing = are fine, like authenticator apps accept. null when a character isn't base32.
export function base32Decode(text: string): Bytes | null {
  const clean = text.replace(/\s+/g, "").replace(/=+$/, "").toUpperCase();
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of clean) {
    const v = B32.indexOf(ch);
    if (v < 0) return null;
    value = ((value << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export const randomSecret = (): Bytes => crypto.getRandomValues(new Uint8Array(20));

export const stepOf = (unixSeconds: number) => Math.floor(unixSeconds / STEP);

// The step number as 8 bytes, big-endian, the message HMAC signs.
export function counterBytes(step: number): Bytes {
  const out = new Uint8Array(8);
  const view = new DataView(out.buffer);
  view.setUint32(0, Math.floor(step / 2 ** 32));
  view.setUint32(4, step >>> 0);
  return out;
}

export async function hmacSha1(key: Bytes, message: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, message));
}

// The low 4 bits of the last byte pick an offset. Read 4 bytes there, drop the top bit, keep the last 6 digits.
export function truncate(mac: Uint8Array) {
  const offset = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return { offset, bin, code: String(bin % 10 ** DIGITS).padStart(DIGITS, "0") };
}

export async function totpAt(secret: Bytes, step: number) {
  const mac = await hmacSha1(secret, counterBytes(step));
  return { step, mac, ...truncate(mac) };
}

export const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ");

export const otpauth = (secret: string, account: string, issuer: string) =>
  `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${DIGITS}&period=${STEP}`;

// RFC 6238 appendix B: the ASCII secret "12345678901234567890" at 59 s gives 94287082, so 287082 in 6 digits.
export const RFC_SECRET = new TextEncoder().encode("12345678901234567890");
export const RFC_EXPECTED = "287082";
