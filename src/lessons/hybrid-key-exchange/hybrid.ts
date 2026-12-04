// Real X25519 (WebCrypto) and real ML-KEM-768 (FIPS 203, from @noble/post-quantum), joined the way
// the X25519MLKEM768 TLS group joins them: ML-KEM bytes first, X25519 bytes second.
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";

export type Bytes = Uint8Array<ArrayBuffer>;

const X = { name: "X25519" } as const;
const enc = new TextEncoder();
const dec = new TextDecoder();
const own = (bytes: Uint8Array): Bytes => new Uint8Array(bytes);

export const utf8 = (text: string): Bytes => enc.encode(text);

export const hex = (bytes: Uint8Array, max = Infinity) => {
  const s = [...bytes.slice(0, max)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return bytes.length > max ? s + "…" : s;
};

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/* X25519 */
export const x25519Keys = () => crypto.subtle.generateKey(X, true, ["deriveBits"]) as Promise<CryptoKeyPair>;

export const rawPublic = async (key: CryptoKey): Promise<Bytes> => new Uint8Array(await crypto.subtle.exportKey("raw", key));

export async function x25519Secret(mine: CryptoKey, theirs: Bytes): Promise<Bytes> {
  const peer = await crypto.subtle.importKey("raw", theirs, X, true, []);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "X25519", public: peer }, mine, 256));
}

/* ML-KEM-768 */
export function kemKeys() {
  const k = ml_kem768.keygen();
  return { publicKey: own(k.publicKey), secretKey: own(k.secretKey) };
}

// Picks a fresh 32-byte secret and locks it to the public key. Only the matching secret key opens the ciphertext.
export function kemEncapsulate(publicKey: Bytes) {
  const e = ml_kem768.encapsulate(publicKey);
  return { ciphertext: own(e.cipherText), secret: own(e.sharedSecret) };
}

export const kemDecapsulate = (ciphertext: Bytes, secretKey: Bytes): Bytes => own(ml_kem768.decapsulate(ciphertext, secretKey));

/* One key from every secret */
// TLS feeds the joined secret into its key schedule. HKDF-SHA-256 stands in for that here.
export async function sessionBytes(secret: Bytes): Promise<Bytes> {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: utf8("belajar session") }, base, 256));
}

const aes = (key: Bytes) => crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt", "decrypt"]);

export async function seal(key: Bytes, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext: Bytes = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(key), utf8(text)));
  return { iv, ciphertext };
}

export const open = async (key: Bytes, iv: Bytes, ciphertext: Bytes) => dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await aes(key), ciphertext));

// A whole handshake in one go, for the demo that only cares about what the attacker ends up needing.
export async function handshake(hybrid: boolean) {
  const [client, server] = await Promise.all([x25519Keys(), x25519Keys()]);
  const classic = await x25519Secret(client.privateKey, await rawPublic(server.publicKey));
  if (!hybrid) return { classic, pq: new Uint8Array() as Bytes };
  // The browser decapsulates to the same secret the server encapsulated, so one side's copy is enough here.
  return { classic, pq: kemEncapsulate(kemKeys().publicKey).secret };
}
