// Real ECDSA P-256 signatures, made and checked in the browser with WebCrypto.
export type Bytes = Uint8Array<ArrayBuffer>;

const CURVE = { name: "ECDSA", namedCurve: "P-256" } as const;
const ALG = { name: "ECDSA", hash: "SHA-256" } as const;
const enc = new TextEncoder();

export const utf8 = (text: string): Bytes => enc.encode(text);

export const hex = (bytes: Uint8Array, max = Infinity) => {
  const s = [...bytes.slice(0, max)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return bytes.length > max ? s + "…" : s;
};

export const newKeys = () => crypto.subtle.generateKey(CURVE, true, ["sign", "verify"]) as Promise<CryptoKeyPair>;

export const rawPublic = async (key: CryptoKey) => new Uint8Array(await crypto.subtle.exportKey("raw", key));

export const sha256 = async (data: Bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", data));

// ECDSA hashes the data with SHA-256 itself, then signs that hash. The result is r and s, 32 bytes each.
export const sign = async (key: CryptoKey, data: Bytes): Promise<Bytes> => new Uint8Array(await crypto.subtle.sign(ALG, key, data));

export const verify = (key: CryptoKey, signature: Bytes, data: Bytes) => crypto.subtle.verify(ALG, key, signature, data);

// A copy with one bit flipped, the smallest change there is.
export function flipBit(bytes: Bytes, index: number): Bytes {
  const copy = bytes.slice();
  copy[index] ^= 0x01;
  return copy;
}

// Positions where two byte strings differ, counting extra or missing bytes at the end.
export function diff(a: Uint8Array, b: Uint8Array) {
  const out: number[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push(i);
  return out;
}
