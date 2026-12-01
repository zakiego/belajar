// Real HS256 tokens, signed in the browser with WebCrypto and a demo secret.
const SECRET = "demo-secret-do-not-use";
const enc = new TextEncoder();

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const b64urlJson = (obj: unknown) => b64url(enc.encode(JSON.stringify(obj)));

let keyPromise: Promise<CryptoKey> | undefined;
export async function hmac(data: string) {
  keyPromise ??= crypto.subtle.importKey("raw", enc.encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", await keyPromise, enc.encode(data));
  return b64url(new Uint8Array(sig));
}

export const HEADER = { alg: "HS256", typ: "JWT" };
export type Token = { h: string; p: string; s: string };

export async function signJwt(payload: unknown): Promise<Token> {
  const h = b64urlJson(HEADER);
  const p = b64urlJson(payload);
  return { h, p, s: await hmac(`${h}.${p}`) };
}

export const tokenHtml = ({ h, p, s }: Token) =>
  `<span class="h">${h}</span><span class="dot">.</span><span class="p">${p}</span><span class="dot">.</span><span class="s">${s}</span>`;

export const headPayload = (t: Token) => `<span class="h">${t.h.slice(0, 4)}</span>.<span class="p">${t.p.slice(0, 8)}</span>`;
