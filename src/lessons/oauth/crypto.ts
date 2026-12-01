// Small Web Crypto helpers for the OAuth lesson. Everything runs in the browser.

export const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

// n random bytes as base64url, like a state, a code or a PKCE verifier
export const randomString = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));

// base64url(SHA-256(text)), the S256 code_challenge from RFC 7636
export async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return b64url(new Uint8Array(digest));
}
