// Real UDP: the 8-byte header with its checksum, a real DNS query to carry, and a lossy
// network that both UDP and TCP run over. No DOM.

export const SRC_IP = "192.168.1.20";
export const DST_IP = "1.1.1.1";

const ipBytes = (ip: string) => ip.split(".").map(Number);
export const utf8 = (s: string) => [...new TextEncoder().encode(s)];

// RFC 768: one's complement sum over a pseudo header (IPs, protocol 17, length), the header and the data.
export function checksum(srcIp: string, dstIp: string, srcPort: number, dstPort: number, data: number[]) {
  const length = 8 + data.length;
  const bytes = [
    ...ipBytes(srcIp), ...ipBytes(dstIp), 0, 17, length >> 8, length & 255,
    srcPort >> 8, srcPort & 255, dstPort >> 8, dstPort & 255, length >> 8, length & 255, 0, 0,
    ...data,
  ];
  if (bytes.length % 2) bytes.push(0);
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 2) sum += (bytes[i] << 8) | bytes[i + 1];
  while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
  const c = ~sum & 0xffff;
  // 0 means "no checksum" in UDP over IPv4, so a real 0 is sent as all ones.
  return c === 0 ? 0xffff : c;
}

export function datagram(srcPort: number, dstPort: number, data: number[], srcIp = SRC_IP, dstIp = DST_IP) {
  const length = 8 + data.length;
  const sum = checksum(srcIp, dstIp, srcPort, dstPort, data);
  const header = [srcPort >> 8, srcPort & 255, dstPort >> 8, dstPort & 255, length >> 8, length & 255, sum >> 8, sum & 255];
  return { header, data, length, sum };
}

export const hex = (n: number, w = 2) => n.toString(16).padStart(w, "0");

// A DNS query for an A record: 12-byte header, the name as length-prefixed labels, type and class.
export function dnsQuery(name: string, id = 0x1a2b) {
  const labels = name.split(".").flatMap((l) => {
    const b = utf8(l);
    return [b.length, ...b];
  });
  return [id >> 8, id & 255, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0, ...labels, 0, 0, 1, 0, 1];
}

/* ---------- A lossy network ---------- */

export const COUNT = 8;
export const GAP = 20; // ms between sends
export const BASE = 40; // one-way delay
export const JITTER = 60;
export const RTO = 200; // TCP's resend timer

// One roll of the dice, shared by both protocols so the comparison is fair.
export type Roll = { lost: boolean[]; jitter: number[]; retryJitter: number[] };

export function roll(lossPct: number, rand = Math.random): Roll {
  const lost: boolean[] = [];
  const jitter: number[] = [];
  const retryJitter: number[] = [];
  for (let i = 0; i < COUNT; i++) {
    lost.push(rand() * 100 < lossPct);
    jitter.push(Math.round(rand() * JITTER));
    retryJitter.push(Math.round(rand() * JITTER));
  }
  return { lost, jitter, retryJitter };
}

export type Fate = {
  n: number;
  lost: boolean;
  // when the packet (or its resend) reaches the receiver, ms after the first send
  arrive: number | null;
  // when the app gets to read it
  read: number | null;
  // TCP only: it arrived but sat in the buffer waiting for an earlier one
  waited: boolean;
};

export function simulate(proto: "udp" | "tcp", r: Roll): Fate[] {
  const fates = r.lost.map((lost, i): Fate => {
    const sent = i * GAP;
    const first = sent + BASE + r.jitter[i];
    if (!lost) return { n: i + 1, lost, arrive: first, read: first, waited: false };
    if (proto === "udp") return { n: i + 1, lost, arrive: null, read: null, waited: false };
    // TCP notices the gap and sends it again. Assume the resend gets through.
    const again = sent + RTO + BASE + r.retryJitter[i];
    return { n: i + 1, lost, arrive: again, read: again, waited: false };
  });
  if (proto === "tcp") {
    // In order: nothing is read before everything ahead of it has arrived.
    let gate = 0;
    for (const f of fates) {
      gate = Math.max(gate, f.arrive!);
      f.waited = gate > f.arrive!;
      f.read = gate;
    }
  }
  return fates;
}

// UDP hands datagrams over in arrival order. How many came after a later-numbered one?
export function outOfOrder(fates: Fate[]) {
  const got = fates.filter((f) => f.arrive !== null).sort((a, b) => a.arrive! - b.arrive!);
  let max = 0;
  let count = 0;
  for (const f of got) {
    if (f.n < max) count++;
    max = Math.max(max, f.n);
  }
  return count;
}
