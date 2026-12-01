// A fake zone and a few helpers. Everything is simulated in the browser, nothing goes on the network.

export type RecordType = "A" | "AAAA" | "CNAME" | "MX";
export type Rr = { name: string; ttl: number; type: RecordType; value: string; line: number };

export const APEX = "shop.com";

// Same order as zoneFile in code.ts, so line k lights with tag `r${k}`.
export const ZONE: Rr[] = (
  [
    ["shop.com", 300, "A", "203.0.113.7"],
    ["shop.com", 300, "AAAA", "2001:db8::7"],
    ["shop.com", 3600, "MX", "10 mail.shop.com."],
    ["www.shop.com", 300, "CNAME", "shop.com."],
    ["mail.shop.com", 300, "A", "203.0.113.25"],
    ["api.shop.com", 60, "A", "203.0.113.40"],
    ["api.shop.com", 60, "A", "203.0.113.41"],
  ] as const
).map(([name, ttl, type, value], line) => ({ name, ttl, type, value, line }));

export type Answer =
  | { kind: "empty" }
  | { kind: "refused" }
  | { kind: "nx" }
  | { kind: "nodata"; via: Rr[] }
  | { kind: "ok"; rows: Rr[]; aliased: boolean };

// Lowercase, no scheme, no path, no trailing dot.
export const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.$/, "");

export const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function lookup(raw: string, type: RecordType): Answer {
  const name = normalize(raw);
  if (!name) return { kind: "empty" };
  if (name !== APEX && !name.endsWith("." + APEX)) return { kind: "refused" };
  const via: Rr[] = [];
  let at = name;
  for (let hop = 0; hop < 8; hop++) {
    const rows = ZONE.filter((r) => r.name === at);
    const hits = rows.filter((r) => r.type === type);
    if (hits.length) return { kind: "ok", rows: [...via, ...hits], aliased: via.length > 0 };
    const alias = rows.find((r) => r.type === "CNAME");
    if (alias) {
      via.push(alias);
      at = normalize(alias.value);
      continue;
    }
    if (rows.length) return { kind: "nodata", via };
    return via.length ? { kind: "nodata", via } : { kind: "nx" };
  }
  return { kind: "nx" };
}

// The parts of a domain the recursive walk needs.
export function parts(domain: string) {
  const labels = domain.split(".");
  const tld = labels.at(-1)!;
  const apex = labels.slice(-2).join(".");
  return {
    tld,
    tldServer: tld === "com" || tld === "net" ? "a.gtld-servers.net" : `a.nic.${tld}`,
    nameServer: `ns1.${apex}`,
    ip: ipFor(domain),
  };
}

// A stable made-up address from the documentation range, so the same name always gets the same IP.
export function ipFor(name: string) {
  let h = 7;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `203.0.113.${1 + (h % 254)}`;
}

// m:ss for a clock in seconds.
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
