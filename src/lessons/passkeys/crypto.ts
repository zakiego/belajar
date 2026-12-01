// A simulated authenticator, run with real WebCrypto: ECDSA P-256 key pairs, signatures over clientData.
const enc = new TextEncoder();
export type Bytes = Uint8Array<ArrayBuffer>;

export const RP = "shop.test";
export const ORIGIN = `https://${RP}`;
export const FAKE_ORIGIN = "https://sh0p.test";

export const hex = (bytes: Uint8Array, max = Infinity) => {
  const s = [...bytes.slice(0, max)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return bytes.length > max ? s + "…" : s;
};

export const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const randomBytes = (n = 32): Bytes => crypto.getRandomValues(new Uint8Array(n));

const ECDSA = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;

// The device makes one key pair per site. Only the public half is ever exported.
export const newPasskey = () => crypto.subtle.generateKey(ECDSA, true, ["sign", "verify"]) as Promise<CryptoKeyPair>;

export const rawPublic = async (key: CryptoKey) => new Uint8Array(await crypto.subtle.exportKey("raw", key));

export type ClientData = { type: "webauthn.create" | "webauthn.get"; challenge: string; origin: string };
export type Assertion = { clientData: ClientData; signature: Bytes };

const sha256 = async (bytes: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

// What the device signs: authData (here just the site's id hash) plus a hash of clientData.
async function signedData(clientData: ClientData) {
  const [rpHash, clientHash] = await Promise.all([sha256(enc.encode(RP)), sha256(enc.encode(JSON.stringify(clientData)))]);
  const out = new Uint8Array(rpHash.length + clientHash.length);
  out.set(rpHash);
  out.set(clientHash, rpHash.length);
  return out;
}

export async function sign(privateKey: CryptoKey, clientData: ClientData): Promise<Assertion> {
  const signature = new Uint8Array(await crypto.subtle.sign(SIGN, privateKey, await signedData(clientData)));
  return { clientData, signature };
}

export async function verify(publicKey: CryptoKey, a: Assertion) {
  return crypto.subtle.verify(SIGN, publicKey, a.signature, await signedData(a.clientData));
}

export type Checks = { sig: boolean; challenge: boolean; origin: boolean };

// The server's three checks, in order.
export async function check(publicKey: CryptoKey, a: Assertion, challenge: string): Promise<Checks> {
  return { sig: await verify(publicKey, a), challenge: a.clientData.challenge === challenge, origin: a.clientData.origin === ORIGIN };
}

// One passkey already registered for shop.test, shared by the sign-in demos.
let saved: Promise<{ keys: CryptoKeyPair; id: string; publicHex: string }> | undefined;
export function account() {
  saved ??= (async () => {
    const keys = await newPasskey();
    return { keys, id: b64url(randomBytes(16)), publicHex: hex(await rawPublic(keys.publicKey)) };
  })();
  return saved;
}
