// Real crypto, run in the browser with WebCrypto: ECDH for the handshake, AES-GCM for records, ECDSA for certificates.
const enc = new TextEncoder();
const dec = new TextDecoder();
export type Bytes = Uint8Array<ArrayBuffer>;

export const hex = (bytes: Uint8Array, max = Infinity) => {
  const s = [...bytes.slice(0, max)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return bytes.length > max ? s + "…" : s;
};

// Hex in groups of two bytes, the way a packet dump reads.
export const hexDump = (bytes: Uint8Array, max = 48) =>
  (hex(bytes.slice(0, max)).match(/.{1,4}/g) ?? []).join(" ") + (bytes.length > max ? " …" : "");

/* ---------- Key exchange ---------- */

const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

export const ecdhPair = () => crypto.subtle.generateKey(ECDH, false, ["deriveBits"]) as Promise<CryptoKeyPair>;

export const rawPublic = async (key: CryptoKey) => new Uint8Array(await crypto.subtle.exportKey("raw", key));

export async function sharedSecret(mine: CryptoKey, theirs: CryptoKey) {
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirs }, mine, 256));
}

// The shared secret is never used as is. HKDF stretches it into the key that encrypts the records.
export async function sessionKeyFrom(secret: Bytes) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode("tls13 key") },
    base,
    { name: "AES-GCM", length: 128 },
    true,
    ["encrypt", "decrypt"],
  );
}

/* ---------- Records ---------- */

export const randomKey = () => crypto.subtle.generateKey({ name: "AES-GCM", length: 128 }, true, ["encrypt", "decrypt"]);

export const rawKey = async (key: CryptoKey) => new Uint8Array(await crypto.subtle.exportKey("raw", key));

export async function seal(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text)));
  return { iv, data };
}

// Throws when a single byte of `data` changed.
export async function open(key: CryptoKey, iv: Bytes, data: Bytes) {
  return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data));
}

/* ---------- Certificates ---------- */

const ECDSA = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;

export type CertBody = { subject: string; issuer: string; notAfter: string; publicKey: string };
export type Cert = { body: CertBody; signature: Bytes };

const signingPair = () => crypto.subtle.generateKey(ECDSA, false, ["sign", "verify"]) as Promise<CryptoKeyPair>;

async function issue(body: CertBody, signer: CryptoKey): Promise<Cert> {
  const signature = new Uint8Array(await crypto.subtle.sign(SIGN, signer, enc.encode(JSON.stringify(body))));
  return { body, signature };
}

export const CA_NAME = "Demo Root CA";
export const HOST = "shop.test";

const day = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type CertKind = "real" | "attacker" | "other" | "expired";

// One CA your browser trusts, and four certificates a server could send.
// The attacker has their own key and claims the same CA, but can't make its signature.
let setup: Promise<{ caPublic: CryptoKey; certs: Record<CertKind, Cert> }> | undefined;
export function certificates() {
  setup ??= (async () => {
    const [ca, attacker, site] = await Promise.all([signingPair(), signingPair(), ecdhPair()]);
    const publicKey = hex(await rawPublic(site.publicKey), 12);
    const now = Date.now();
    const valid = isoDay(now + 90 * day);
    const [real, fake, other, expired] = await Promise.all([
      issue({ subject: HOST, issuer: CA_NAME, notAfter: valid, publicKey }, ca.privateKey),
      issue({ subject: HOST, issuer: CA_NAME, notAfter: valid, publicKey }, attacker.privateKey),
      issue({ subject: "other.test", issuer: CA_NAME, notAfter: valid, publicKey }, ca.privateKey),
      issue({ subject: HOST, issuer: CA_NAME, notAfter: isoDay(now - 30 * day), publicKey }, ca.privateKey),
    ]);
    return { caPublic: ca.publicKey, certs: { real, attacker: fake, other, expired } };
  })();
  return setup;
}

export type CertCheck = { sig: boolean; name: boolean; date: boolean };

export async function checkCert(cert: Cert, host = HOST): Promise<CertCheck> {
  const { caPublic } = await certificates();
  const sig = cert.body.issuer === CA_NAME && (await crypto.subtle.verify(SIGN, caPublic, cert.signature, enc.encode(JSON.stringify(cert.body))));
  return { sig, name: cert.body.subject === host, date: isoDay(Date.now()) <= cert.body.notAfter };
}
