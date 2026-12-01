// A simulated preview server inside a cloud network: fake DNS, fake hosts, real URL parsing
// (the browser's WHATWG parser, the same one Node's fetch uses) and real CIDR math.

export const METADATA_IP = "169.254.169.254";
export const CREDS_PATH = "/latest/meta-data/iam/security-credentials/app-role";

// What this network's DNS answers. The attacker controls evil.test, so they pick its records.
export const DNS: Record<string, string> = {
  "news.test": "203.0.113.10",
  "blog.test": "203.0.113.20",
  "evil.test": "198.51.100.66",
  "redirect.evil.test": "198.51.100.66",
  "metadata.evil.test": METADATA_IP,
  localhost: "127.0.0.1",
  "admin.internal": "10.0.0.5",
};

export const ALLOWED = ["news.test", "blog.test"];

export type RangeKey = "thisNet" | "private" | "cgnat" | "loopback" | "linkLocal" | "ula" | "v6LinkLocal";
export const RANGES: { cidr: string; key: RangeKey }[] = [
  { cidr: "0.0.0.0/8", key: "thisNet" },
  { cidr: "10.0.0.0/8", key: "private" },
  { cidr: "100.64.0.0/10", key: "cgnat" },
  { cidr: "127.0.0.0/8", key: "loopback" },
  { cidr: "169.254.0.0/16", key: "linkLocal" },
  { cidr: "172.16.0.0/12", key: "private" },
  { cidr: "192.168.0.0/16", key: "private" },
];

const v4 = (ip: string) => {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
};

function inCidr(ip: number, cidr: string) {
  const [base, bits] = cidr.split("/");
  const mask = Number(bits) === 0 ? 0 : (~0 << (32 - Number(bits))) >>> 0;
  return ((ip & mask) >>> 0) === ((v4(base)! & mask) >>> 0);
}

// "[::ffff:a9fe:a9fe]" → "169.254.169.254". Other IPv6 stays as it is, lower case, no brackets.
export function normalizeIp(host: string) {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  const mapped = h.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mapped) {
    const hi = parseInt(mapped[1], 16);
    const lo = parseInt(mapped[2], 16);
    return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  const dotted = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return dotted ? dotted[1] : h;
}

export const isIpLiteral = (host: string) => v4(host) !== null || host.startsWith("[");

// The range an address falls in, or null when it's public.
export function privateRange(ip: string): { cidr: string; key: RangeKey } | null {
  const n = v4(ip);
  if (n !== null) return RANGES.find((r) => inCidr(n, r.cidr)) ?? null;
  if (ip === "::1") return { cidr: "::1/128", key: "loopback" };
  if (/^f[cd]/.test(ip)) return { cidr: "fc00::/7", key: "ula" };
  if (/^fe[89ab]/.test(ip)) return { cidr: "fe80::/10", key: "v6LinkLocal" };
  return null;
}

export function resolve(host: string): string | null {
  if (isIpLiteral(host)) return normalizeIp(host);
  return DNS[host] ?? null;
}

export type Kind = "public" | "metadata" | "admin" | "redirect" | "missing";
export type Reply = { status: number; kind: Kind; location?: string; body: string };

// What answers at an address. Only the server, inside the network, can reach the private ones.
export function respond(ip: string, url: URL): Reply {
  if (ip === METADATA_IP) {
    if (url.pathname === CREDS_PATH) {
      return {
        status: 200,
        kind: "metadata",
        body: JSON.stringify(
          {
            Code: "Success",
            AccessKeyId: "ASIAIOSFODNN7EXAMPLE",
            SecretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
            Token: "IQoJb3JpZ2luX2VjEXAMPLE…",
            Expiration: "2026-12-02T18:00:00Z",
          },
          null,
          2,
        ),
      };
    }
    if (url.pathname.startsWith("/latest/meta-data")) {
      return { status: 200, kind: "metadata", body: "ami-id\nhostname\niam/\nlocal-ipv4\nsecurity-credentials/app-role" };
    }
    return { status: 404, kind: "missing", body: "Not Found" };
  }
  if (ip === "127.0.0.1" || ip === "::1" || ip === "10.0.0.5") {
    return { status: 200, kind: "admin", body: "<title>Admin console (internal only)</title> Users · Billing · Delete account" };
  }
  if (url.hostname === "redirect.evil.test") {
    return { status: 302, kind: "redirect", location: `http://${METADATA_IP}${CREDS_PATH}`, body: "" };
  }
  if (url.hostname === "news.test") return { status: 200, kind: "public", body: "<title>Rain expected all week</title>" };
  if (url.hostname === "blog.test") return { status: 200, kind: "public", body: "<title>Ten tips for faster pages</title>" };
  return { status: 200, kind: "public", body: "<title>Totally normal page</title>" };
}

export type Defense = "none" | "blocklist" | "ranges" | "allowlist";
export type Check = { ok: true } | { ok: false; why: "blocklist" | "range" | "allowlist" | "scheme"; range?: { cidr: string; key: RangeKey } };

const BLOCKLIST = [METADATA_IP, "localhost", "127.0.0.1"];

// The check a defense runs on one hop. The blocklist only ever sees the raw text the user typed.
export function check(defense: Defense, url: URL, ip: string | null, raw: string | null): Check {
  if (defense === "blocklist") {
    if (raw !== null && BLOCKLIST.some((b) => raw.toLowerCase().includes(b))) return { ok: false, why: "blocklist" };
    return { ok: true };
  }
  if (defense === "ranges") {
    if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, why: "scheme" };
    const range = ip ? privateRange(ip) : null;
    return range ? { ok: false, why: "range", range } : { ok: true };
  }
  if (defense === "allowlist") {
    return url.protocol === "https:" && ALLOWED.includes(url.hostname) ? { ok: true } : { ok: false, why: "allowlist" };
  }
  return { ok: true };
}

export type Hop = { url: URL; ip: string | null; check: Check; response: Reply | null; error?: "dns" | "scheme" };

// Fetch like a preview server would: check, resolve once, connect to that address, follow up to 3 redirects.
// The range and allowlist defenses run their check again on every hop.
export function preview(raw: string, defense: Defense): { hops: Hop[]; error?: "parse" } {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { hops: [], error: "parse" };
  }
  const hops: Hop[] = [];
  for (let i = 0; i < 4; i++) {
    const ip = url.protocol === "http:" || url.protocol === "https:" ? resolve(url.hostname) : null;
    const c = check(defense, url, ip, i === 0 ? raw : null);
    const hop: Hop = { url, ip, check: c, response: null };
    hops.push(hop);
    if (!c.ok) break;
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      hop.error = "scheme";
      break;
    }
    if (!ip) {
      hop.error = "dns";
      break;
    }
    hop.response = respond(ip, url);
    if (hop.response.kind !== "redirect") break;
    url = new URL(hop.response.location!, url);
  }
  return { hops };
}

// A title for the preview card: the <title>, or the start of the body.
export function cardTitle(body: string) {
  const m = body.match(/<title>(.*?)<\/title>/);
  return m ? m[1] : body.replace(/\s+/g, " ").slice(0, 60);
}
