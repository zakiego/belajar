// A tiny notes API that answers real HTTP/1.1 messages, plus the registered status codes. No DOM.

export type Method = "GET" | "POST" | "PUT" | "DELETE";
export const HOST = "api.shop.test";
export const TOKEN = "Bearer t0k3n";
export const BODY = '{"text":"buy eggs"}';

export const bytes = (s: string) => new TextEncoder().encode(s).length;

const STORE: Record<string, string> = { "1": "buy milk", "2": "call the bank" };

export type Why =
  | "list" | "one" | "created" | "updated" | "deleted"
  | "missing" | "noRoute" | "method" | "auth" | "badJson" | "noText";

export type Res = { status: number; headers: [string, string][]; body: string; why: Why };

export const REASONS: Record<number, string> = {
  100: "Continue", 101: "Switching Protocols",
  200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 206: "Partial Content",
  301: "Moved Permanently", 302: "Found", 303: "See Other", 304: "Not Modified", 307: "Temporary Redirect", 308: "Permanent Redirect",
  400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed",
  409: "Conflict", 410: "Gone", 413: "Content Too Large", 415: "Unsupported Media Type", 418: "I'm a teapot",
  422: "Unprocessable Content", 429: "Too Many Requests",
  500: "Internal Server Error", 501: "Not Implemented", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout",
};

export const hasBody = (m: Method) => m === "POST" || m === "PUT";

export function requestText(method: Method, path: string, body: string, auth: boolean) {
  const lines = [`${method} ${path} HTTP/1.1`, `Host: ${HOST}`, "Accept: application/json"];
  if (auth) lines.push(`Authorization: ${TOKEN}`);
  if (hasBody(method)) lines.push("Content-Type: application/json", `Content-Length: ${bytes(body)}`);
  return `${lines.join("\n")}\n\n${hasBody(method) ? body : ""}`;
}

export function responseText(r: Res) {
  const headers = [...r.headers];
  if (r.body) headers.push(["Content-Type", "application/json"], ["Content-Length", String(bytes(r.body))]);
  const head = [`HTTP/1.1 ${r.status} ${REASONS[r.status]}`, ...headers.map(([k, v]) => `${k}: ${v}`)];
  return `${head.join("\n")}\n\n${r.body}`;
}

const json = (v: unknown) => JSON.stringify(v);
const res = (status: number, why: Why, body = "", headers: [string, string][] = []): Res => ({ status, why, body, headers });

// Same order as the Express code beside it: the JSON parser runs on every request (400),
// then routing (404, 405), then auth (401), then the body's content (400), then the data (404).
export function handle(method: Method, rawPath: string, body: string, auth: boolean): Res {
  let parsed: unknown = null;
  // An empty body is no body at all, not broken JSON.
  if (hasBody(method) && body !== "") {
    try {
      parsed = JSON.parse(body);
    } catch {
      return res(400, "badJson");
    }
  }

  const path = rawPath.split("?")[0].replace(/\/+$/, "") || "/";
  const one = path.match(/^\/notes\/(\d+)$/);
  if (path !== "/notes" && !one) return res(404, "noRoute");

  const allow = path === "/notes" ? ["GET", "POST"] : ["GET", "PUT", "DELETE"];
  if (!allow.includes(method)) return res(405, "method", "", [["Allow", allow.join(", ")]]);

  if (method !== "GET" && !auth) return res(401, "auth", "", [["WWW-Authenticate", "Bearer"]]);

  let text = "";
  if (hasBody(method)) {
    const t = (parsed as { text?: unknown } | null)?.text;
    if (typeof t !== "string" || !t.trim()) return res(400, "noText");
    text = t;
  }

  if (!one) {
    if (method === "GET") return res(200, "list", json(Object.entries(STORE).map(([id, t]) => ({ id: Number(id), text: t }))));
    return res(201, "created", json({ id: 3, text }), [["Location", "/notes/3"]]);
  }
  const id = one[1];
  if (!(id in STORE)) return res(404, "missing");
  if (method === "GET") return res(200, "one", json({ id: Number(id), text: STORE[id] }));
  if (method === "PUT") return res(200, "updated", json({ id: Number(id), text }));
  return res(204, "deleted");
}

// The class a client falls back on for a code it doesn't know (RFC 9110, section 15).
export const classOf = (code: number) => Math.floor(code / 100);
