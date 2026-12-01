// Real HMAC-SHA256 with WebCrypto, the way a payment provider signs a webhook and your server checks it.
const enc = new TextEncoder();

export const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

// An empty secret can't be an HMAC key, so callers check for one first.
export async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message))));
}

// The secret the provider handed out when you registered your URL.
export const SECRET = "whsec_42";

// 2025-12-01 12:00:04 UTC, the moment the customer pays.
export const T0 = 1764590404;

export const EVENT = { id: "evt_1A2B", type: "payment.succeeded", data: { amount: 4200, currency: "usd" } };
export const RAW = JSON.stringify(EVENT);

// Header value: the timestamp, then the HMAC of "timestamp.body".
export const signHeader = async (t: number, body: string, secret = SECRET) => `t=${t},v1=${await hmacHex(secret, `${t}.${body}`)}`;

export const v1Of = (header: string) => header.split("v1=")[1] ?? "";
