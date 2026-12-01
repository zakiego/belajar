// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { NatCopy } from "./copy";

export const samples = (c: NatCopy["code"]) => {

const router = `// ${c.outbound}
function outbound(pkt) {
  const port = nextFreePort();                         //#out
  table.set(port, { inside: pkt.src, remote: pkt.dst }); //#out
  pkt.src = \`\${PUBLIC_IP}:\${port}\`;                    //#out
  wan.send(pkt);                                       //#send
}

// ${c.inbound}
function inbound(pkt) {
  const row = table.get(pkt.dst.port);                 //#in,drop
  if (!row) return; // ${c.dropIt} //#drop
  pkt.dst = row.inside;                                //#in
  lan.send(pkt);                                       //#in
}`;

const filter = `function inbound(pkt) {
  const row = table.get(pkt.dst.port);                 //#lookup
  if (!row) return drop(pkt);                          //#none
  // ${c.filter}
  if (row.remote && row.remote !== pkt.src) {          //#sender
    return drop(pkt);                                  //#sender
  }
  pkt.dst = row.inside;                                //#pass
  lan.send(pkt);                                       //#pass
}

// ${c.manual}
table.set(8080, { inside: "192.168.1.20:80", remote: null }); //#forward`;

const ranges = `const RESERVED = [
  "10.0.0.0/8",      // RFC 1918    //#private
  "172.16.0.0/12",   // RFC 1918    //#private
  "192.168.0.0/16",  // RFC 1918    //#private
  "100.64.0.0/10",   // CGNAT       //#cgnat
  "127.0.0.0/8",     // loopback    //#loopback
  "169.254.0.0/16",  // link-local  //#linkLocal
  "192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24", // docs //#doc
];
const isReserved = (ip) => RESERVED.some((r) => inPrefix(ip, r)); //#check`;

  return { router, filter, ranges };
};
