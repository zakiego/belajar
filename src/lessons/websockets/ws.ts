// A WebSocket simulated in the browser: the real handshake math (SHA-1 + base64 in Web Crypto)
// and real frame bytes (RFC 6455). Nothing touches the network.
const enc = new TextEncoder();

export const HOST = "chat.test";
export const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ");
export const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
export const byteLength = (s: string) => enc.encode(s).length;

// Sec-WebSocket-Key: 16 random bytes, base64.
export const randomKey = () => base64(crypto.getRandomValues(new Uint8Array(16)));

// Sec-WebSocket-Accept: base64(SHA-1(key + GUID)).
export async function acceptFor(key: string) {
  const digest = await crypto.subtle.digest("SHA-1", enc.encode(key + GUID));
  return base64(new Uint8Array(digest));
}

export const upgradeRequest = (key: string) =>
  [
    "GET /room HTTP/1.1",
    `Host: ${HOST}`,
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Key: ${key}`,
    "Sec-WebSocket-Version: 13",
  ].join("\n");

export const upgradeResponse = (accept: string) =>
  ["HTTP/1.1 101 Switching Protocols", "Upgrade: websocket", "Connection: Upgrade", `Sec-WebSocket-Accept: ${accept}`].join("\n");

/* ---------- Frames ---------- */

export type Frame = {
  bytes: Uint8Array;
  head: Uint8Array;
  mask: Uint8Array | null;
  text: Uint8Array;
  payload: Uint8Array;
};

// One unfragmented text frame. Frames from the browser are masked with 4 random bytes; frames from the server are not.
export function textFrame(message: string, fromClient: boolean): Frame {
  const text = enc.encode(message);
  const n = text.length;
  const maskBit = fromClient ? 0x80 : 0;
  const head = n < 126 ? new Uint8Array([0x81, maskBit | n]) : new Uint8Array([0x81, maskBit | 126, n >> 8, n & 0xff]);
  const mask = fromClient ? crypto.getRandomValues(new Uint8Array(4)) : null;
  const payload = mask ? text.map((b, i) => b ^ mask[i % 4]) : text;
  const bytes = new Uint8Array(head.length + (mask?.length ?? 0) + n);
  bytes.set(head, 0);
  if (mask) bytes.set(mask, head.length);
  bytes.set(payload, head.length + (mask?.length ?? 0));
  return { bytes, head, mask, text, payload };
}
