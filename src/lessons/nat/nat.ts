// A home router's NAT, done for real: a translation table, port allocation, inbound filtering,
// and the reserved IPv4 ranges. No DOM.

export const PUBLIC_IP = "198.51.100.7";
export const SERVER = "203.0.113.10:443";
export const STRANGER = "203.0.113.99:5555";
export const FIRST_PORT = 40000;

export type Device = "laptop" | "phone";
export const DEVICE_IP: Record<Device, string> = { laptop: "192.168.1.20", phone: "192.168.1.31" };

export type Mapping = { inside: string; device: Device | "forward"; publicPort: number; remote: string | null };

export type Nat = { table: Mapping[]; nextPort: number; srcPort: Record<Device, number> };

export const newNat = (): Nat => ({ table: [], nextPort: FIRST_PORT, srcPort: { laptop: 51000, phone: 51000 } });

// A device opens a connection to the server. Both pick source ports on their own, so they can collide;
// the router gives each a different public port, which is what keeps the replies apart.
export function open(nat: Nat, device: Device) {
  const inside = `${DEVICE_IP[device]}:${nat.srcPort[device]}`;
  nat.srcPort[device] += 1;
  const m: Mapping = { inside, device, publicPort: nat.nextPort, remote: SERVER };
  nat.nextPort += 1;
  nat.table.push(m);
  return m;
}

export const FORWARD: Mapping = { inside: "192.168.1.20:80", device: "forward", publicPort: 8080, remote: null };

export type Inbound =
  | { kind: "forwarded"; m: Mapping }
  | { kind: "noMapping" }
  | { kind: "wrongSender"; m: Mapping };

// A packet arrives at PUBLIC_IP:port from `from`. Address and port dependent filtering, the
// common default: a mapping only lets in the remote it was opened to. A port forward lets anyone in.
export function inbound(nat: Nat, port: number, from: string, forward: boolean): Inbound {
  if (forward && port === FORWARD.publicPort) return { kind: "forwarded", m: FORWARD };
  const m = nat.table.find((r) => r.publicPort === port);
  if (!m) return { kind: "noMapping" };
  if (m.remote !== from) return { kind: "wrongSender", m };
  return { kind: "forwarded", m };
}

/* ---------- Address ranges ---------- */

export function parseIp(text: string): number | null {
  const m = text.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  if (p.some((x) => x > 255)) return null;
  return ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
}

export type RangeKind = "private" | "cgnat" | "loopback" | "linkLocal" | "doc";
export type Range = { prefix: string; net: number; len: number; kind: RangeKind };

const r = (prefix: string, kind: RangeKind): Range => {
  const [ip, len] = prefix.split("/");
  return { prefix, net: parseIp(ip)!, len: Number(len), kind };
};

export const RANGES: Range[] = [
  r("10.0.0.0/8", "private"),
  r("172.16.0.0/12", "private"),
  r("192.168.0.0/16", "private"),
  r("100.64.0.0/10", "cgnat"),
  r("127.0.0.0/8", "loopback"),
  r("169.254.0.0/16", "linkLocal"),
  r("192.0.2.0/24", "doc"),
  r("198.51.100.0/24", "doc"),
  r("203.0.113.0/24", "doc"),
];

const mask = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
export const inRange = (ip: number, range: Range) => ((ip ^ range.net) & mask(range.len)) === 0;
export const classify = (ip: number) => RANGES.find((x) => inRange(ip, x)) ?? null;
export const bits = (n: number) => (n >>> 0).toString(2).padStart(32, "0");
