// IPv4 routing done for real on 32-bit numbers: parse, mask, longest prefix match, TTL. No DOM.

export type Route = {
  prefix: string;
  net: number;
  len: number;
  // next hop address, or null when the network is directly connected
  via: string | null;
  // who the next hop is, or the interface for a direct route
  hop: string;
};

export function parseIp(text: string): number | null {
  const m = text.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

export const maskOf = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);

export function route(prefix: string, via: string | null, hop: string): Route {
  const [ip, len] = prefix.split("/");
  return { prefix, net: parseIp(ip)!, len: Number(len), via, hop };
}

// The first `len` bits of dst equal the route's network bits.
export const matches = (dst: number, r: Route) => ((dst ^ r.net) & maskOf(r.len)) === 0;

export function lookup(dst: number, table: Route[]) {
  let best: Route | null = null;
  for (const r of table) if (matches(dst, r) && (!best || r.len > best.len)) best = r;
  return best;
}

export const bits = (n: number) => (n >>> 0).toString(2).padStart(32, "0");

/* The walk-through: laptop → R1 → R2 → R3 → server. Links between routers are /30s in 192.0.2.0/24. */
export const SRC = "198.51.100.10";
export const DST = "203.0.113.25";

export const WALK = {
  laptop: [route("198.51.100.0/24", null, "eth0"), route("0.0.0.0/0", "198.51.100.1", "R1")],
  r1: [route("198.51.100.0/24", null, "eth0"), route("0.0.0.0/0", "192.0.2.2", "R2")],
  r2: [
    route("198.51.100.0/24", "192.0.2.1", "R1"),
    route("203.0.0.0/16", "192.0.2.13", "R4"),
    route("203.0.113.0/24", "192.0.2.6", "R3"),
    route("0.0.0.0/0", "192.0.2.9", "ISP"),
  ],
  r3: [route("203.0.113.0/24", null, "eth1"), route("0.0.0.0/0", "192.0.2.5", "R2")],
};

/* The sandbox table: nested prefixes, so one address can match several routes. */
export const LAB: Route[] = [
  route("0.0.0.0/0", "192.0.2.1", "ISP"),
  route("10.0.0.0/8", "10.255.0.1", "VPN"),
  route("10.20.0.0/16", "10.20.0.1", "DC"),
  route("10.20.30.0/24", null, "eth1"),
  route("10.20.30.40/32", "10.20.30.2", "LB"),
];

/* TTL: three routers between the laptop and the server. With the loop on, R3's route
   for the server points back at R2, and R2's points at R3. */
export type Hop = { router: string; ttl: number; dropped: boolean };

export function walk(ttl: number, loop: boolean) {
  const hops: Hop[] = [];
  let t = ttl;
  for (let i = 0; ; i++) {
    if (!loop && i === 3) return { hops, delivered: true, left: t };
    const router = i < 3 ? ["R1", "R2", "R3"][i] : i % 2 === 1 ? "R2" : "R3";
    // A router takes 1 off. If that leaves 0, the packet dies here.
    if (t <= 1) {
      hops.push({ router, ttl: t, dropped: true });
      return { hops, delivered: false, left: 0 };
    }
    hops.push({ router, ttl: t, dropped: false });
    t -= 1;
  }
}
