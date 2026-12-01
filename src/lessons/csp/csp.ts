// A small Content-Security-Policy engine for script-src, following CSP Level 3: the fallback from
// script-src-elem / script-src-attr to script-src to default-src, 'self', host and scheme sources,
// nonces, hashes, and the rule that a nonce, a hash or 'strict-dynamic' switches 'unsafe-inline' off.

export const ORIGIN = "https://blog.test";
export const PAGE_NONCE = "r4nd0m";

export type Item = {
  id: string;
  kind: "external" | "inline" | "handler";
  html: string;
  mine: boolean;
  src?: string;
  nonce?: string;
  body?: string;
};

// The page in the sandbox: three scripts the site wrote, three an attacker slipped into a comment.
export const ITEMS: Item[] = [
  { id: "app", kind: "external", html: `<script src="/app.js">`, mine: true, src: `${ORIGIN}/app.js` },
  { id: "cdn", kind: "external", html: `<script src="https://cdn.test/chart.js">`, mine: true, src: "https://cdn.test/chart.js" },
  { id: "init", kind: "inline", html: `<script nonce="${PAGE_NONCE}">initComments()</script>`, mine: true, nonce: PAGE_NONCE, body: "initComments()" },
  { id: "inj", kind: "inline", html: `<script>steal()</script>`, mine: false, body: "steal()" },
  { id: "handler", kind: "handler", html: `<img src="x" onerror="steal()">`, mine: false, body: "steal()" },
  { id: "evil", kind: "external", html: `<script src="https://evil.test/x.js">`, mine: false, src: "https://evil.test/x.js" },
];

export type Policy = Map<string, string[]>;

// "a b; c d" → { a: [b], c: [d] }. Directive names are case-insensitive, and the first copy of a directive wins.
export function parsePolicy(text: string): Policy {
  const out: Policy = new Map();
  for (const part of text.split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens[0].toLowerCase();
    if (!out.has(name)) out.set(name, tokens.slice(1));
  }
  return out;
}

export function serialize(policy: Policy) {
  return [...policy].map(([name, list]) => [name, ...list].join(" ")).join("; ");
}

// Adds a source to script-src, making the directive when it isn't there yet.
export function addSource(text: string, source: string) {
  const policy = parsePolicy(text);
  const list = policy.get("script-src") ?? [];
  if (!list.some((s) => s.toLowerCase() === source.toLowerCase())) list.push(source);
  if (!policy.has("script-src")) {
    return serialize(new Map([["script-src", list], ...policy]));
  }
  policy.set("script-src", list);
  return serialize(policy);
}

const lower = (s: string) => s.toLowerCase();
const isNonceOrHash = (s: string) => /^'(nonce-|sha(256|384|512)-)/i.test(s);

function matchUrl(token: string, url: URL) {
  const t = lower(token);
  if (t === "'self'") return url.origin === ORIGIN;
  if (t === "*") return url.protocol === "https:" || url.protocol === "http:";
  if (/^[a-z][a-z0-9+.-]*:$/.test(t)) return url.protocol === t || (t === "http:" && url.protocol === "https:");
  if (t.startsWith("'")) return false;
  const m = t.match(/^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([a-z0-9.-]+|\*)(?::(\d+|\*))?(\/\S*)?$/);
  if (!m) return false;
  const [, scheme, wild, host, port, path] = m;
  // No scheme means the page's own, https here.
  const want = scheme ?? "https";
  if (url.protocol !== `${want}:` && !(want === "http" && url.protocol === "https:")) return false;
  if (host !== "*" && (wild ? !url.hostname.endsWith(`.${host}`) : url.hostname !== host)) return false;
  if (port !== "*" && (port ?? "") !== url.port) return false;
  if (path && (path.endsWith("/") ? !url.pathname.startsWith(path) : url.pathname !== path)) return false;
  return true;
}

export type Reason =
  | "noPolicy"
  | "source"
  | "nonce"
  | "hash"
  | "unsafeInline"
  | "notListed"
  | "strictDynamic"
  | "noNonce"
  | "inlineIgnored"
  | "handlerNonce"
  | "handlerInline";

export type Verdict = { allowed: boolean; reason: Reason; directive: string | null; token?: string };

// hashes: the base64 SHA-256 of each inline body, keyed by item id.
export function evaluate(policy: Policy, item: Item, hashes: Record<string, string> = {}): Verdict {
  const first = item.kind === "handler" ? "script-src-attr" : "script-src-elem";
  const directive = [first, "script-src", "default-src"].find((d) => policy.has(d)) ?? null;
  if (!directive) return { allowed: true, reason: "noPolicy", directive };
  const list = policy.get(directive)!;
  const has = (s: string) => list.some((x) => lower(x) === s);
  const strict = has("'strict-dynamic'");
  const nonceOrHash = list.some(isNonceOrHash);
  const hash = hashes[item.id];
  const hashHit = hash !== undefined && list.some((x) => x === `'sha256-${hash}'`);

  if (item.kind === "handler") {
    if (hashHit && has("'unsafe-hashes'")) return { allowed: true, reason: "hash", directive };
    if (has("'unsafe-inline'") && !nonceOrHash && !strict) return { allowed: true, reason: "unsafeInline", directive };
    return { allowed: false, reason: nonceOrHash ? "handlerNonce" : "handlerInline", directive };
  }

  if (item.nonce && list.some((x) => x === `'nonce-${item.nonce}'`)) return { allowed: true, reason: "nonce", directive };

  if (item.kind === "external") {
    if (strict) return { allowed: false, reason: "strictDynamic", directive };
    const url = new URL(item.src!);
    const token = list.find((x) => matchUrl(x, url));
    return token ? { allowed: true, reason: "source", directive, token } : { allowed: false, reason: "notListed", directive };
  }

  if (hashHit) return { allowed: true, reason: "hash", directive };
  if (has("'unsafe-inline'")) {
    if (nonceOrHash || strict) return { allowed: false, reason: "inlineIgnored", directive };
    return { allowed: true, reason: "unsafeInline", directive };
  }
  return { allowed: false, reason: "noNonce", directive };
}

export async function sha256b64(text: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...digest));
}

export const randomNonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
