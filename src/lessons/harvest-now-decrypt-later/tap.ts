// Real X25519 and AES-GCM, run in the browser with WebCrypto. The tap only ever holds what crossed the wire.
export type Bytes = Uint8Array<ArrayBuffer>;

const X = { name: "X25519" } as const;
// The fixed PKCS#8 header of an X25519 private key. The 32-byte key follows it.
const PKCS8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20]);
const enc = new TextEncoder();
const dec = new TextDecoder();

export const utf8 = (text: string): Bytes => enc.encode(text);

export const hex = (bytes: Uint8Array, max = Infinity) => {
  const s = [...bytes.slice(0, max)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return bytes.length > max ? s + "…" : s;
};

export const newKeys = () => crypto.subtle.generateKey(X, true, ["deriveBits"]) as Promise<CryptoKeyPair>;

export const rawPublic = async (key: CryptoKey): Promise<Bytes> => new Uint8Array(await crypto.subtle.exportKey("raw", key));

export const rawPrivate = async (key: CryptoKey): Promise<Bytes> => new Uint8Array(await crypto.subtle.exportKey("pkcs8", key)).slice(-32);

// What an attacker does with 32 recovered bytes: wrap them back into a usable private key.
export function privateFromRaw(raw: Bytes) {
  const der = new Uint8Array(PKCS8.length + raw.length);
  der.set(PKCS8);
  der.set(raw, PKCS8.length);
  return crypto.subtle.importKey("pkcs8", der, X, false, ["deriveBits"]);
}

export async function sharedSecret(mine: CryptoKey, theirs: Bytes): Promise<Bytes> {
  const peer = await crypto.subtle.importKey("raw", theirs, X, true, []);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "X25519", public: peer }, mine, 256));
}

// HKDF turns the shared secret into an AES key, the way a TLS key schedule would.
export async function sessionKey(secret: Bytes) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: utf8("belajar session") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function seal(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext: Bytes = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, utf8(text)));
  return { iv, ciphertext };
}

export const open = async (key: CryptoKey, iv: Bytes, ciphertext: Bytes) => dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext));
