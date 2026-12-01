// Head-of-line blocking and connection lookup, computed for real. No DOM.

/* ---------- Streams over one connection ---------- */

export const STREAMS = ["html", "css", "img"] as const;
export type StreamId = (typeof STREAMS)[number];
export const PER_STREAM = 3;
export const SLOT = 10; // ms between packet arrivals
export const RESEND_AT = 160; // when a lost packet's resend arrives

export type Pkt = { i: number; stream: StreamId; part: number };

// Packets go out interleaved: html1 css1 img1 html2 css2 img2 …
export const PACKETS: Pkt[] = Array.from({ length: STREAMS.length * PER_STREAM }, (_, i) => ({
  i,
  stream: STREAMS[i % STREAMS.length],
  part: Math.floor(i / STREAMS.length) + 1,
}));

export const arrival = (p: Pkt, lost: Set<number>) => (lost.has(p.i) ? RESEND_AT : SLOT * (p.i + 1));

// When the app can read each packet. TCP keeps one order for every byte, QUIC one order per stream.
export function readTimes(proto: "tcp" | "quic", lost: Set<number>) {
  const gate: Record<string, number> = {};
  return PACKETS.map((p) => {
    const key = proto === "tcp" ? "all" : p.stream;
    gate[key] = Math.max(gate[key] ?? 0, arrival(p, lost));
    return { ...p, arrive: arrival(p, lost), read: gate[key] };
  });
}

export function streamDone(proto: "tcp" | "quic", lost: Set<number>) {
  const times = readTimes(proto, lost);
  return Object.fromEntries(STREAMS.map((s) => [s, Math.max(...times.filter((t) => t.stream === s).map((t) => t.read))])) as Record<StreamId, number>;
}

/* ---------- Connection migration ---------- */

export const SERVER = "203.0.113.10:443";
export const PATHS = {
  wifi: "192.0.2.44:51000",
  cell: "198.51.100.7:40211",
};
// Connection IDs the server issued for this one connection. The client switches to a fresh one on a new path.
export const CIDS = { wifi: "8f3a91c2", cell: "51c2e07d" };

export type Net = keyof typeof PATHS;

export function serverTable(proto: "tcp" | "quic") {
  return proto === "tcp"
    ? [{ key: `${PATHS.wifi} → ${SERVER}`, conn: "#7" }]
    : [
        { key: CIDS.wifi, conn: "#7" },
        { key: CIDS.cell, conn: "#7" },
      ];
}

export function packetKey(proto: "tcp" | "quic", net: Net) {
  return proto === "tcp" ? `${PATHS[net]} → ${SERVER}` : CIDS[net];
}

export function lookup(proto: "tcp" | "quic", net: Net) {
  const key = packetKey(proto, net);
  const hit = serverTable(proto).findIndex((r) => r.key === key);
  return { key, hit };
}
