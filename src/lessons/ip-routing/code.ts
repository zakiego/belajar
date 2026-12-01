// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { IpRoutingCopy } from "./copy";

export const samples = (c: IpRoutingCopy["code"]) => {

const host = `// ${c.sameRule}
const packet = { src, dst, ttl: 64, data };   //#host
const route = lookup(dst, myRoutes);          //#host
send(route.via ?? dst, packet);               //#host`;

const forward = `// ${c.everyRouter}
function forward(packet) {
  packet.ttl -= 1;                                   //#ttl
  if (packet.ttl === 0) {                            //#expire
    return icmp(packet.src, "Time Exceeded");        //#expire
  }
  const route = lookup(packet.dst, routes);          //#lookup
  if (!route) return icmp(packet.src, "Unreachable"); // ${c.noRoute}
  if (route.via) return send(route.via, packet);     //#via
  send(packet.dst, packet); // ${c.onLink}  //#direct
}`;

const table = `$ ip route
default via 192.0.2.1             //#r0
10.0.0.0/8 via 10.255.0.1         //#r8
10.20.0.0/16 via 10.20.0.1        //#r16
10.20.30.0/24 dev eth1            //#r24
10.20.30.40/32 via 10.20.30.2     //#r32`;

const lookup = `function lookup(dst, routes) {
  let best = null;
  for (const r of routes) {                         //#scan
    // ${c.zeroMask}
    const mask = r.len ? ~0 << (32 - r.len) : 0;    //#mask
    if ((dst & mask) !== (r.net & mask)) continue;  //#mask
    if (!best || r.len > best.len) best = r;        //#longest
  }
  return best;                                      //#longest
}`;

const ttl = `function forward(packet) {
  packet.ttl -= 1;                                   //#ttl
  if (packet.ttl === 0) {                            //#expire
    return icmp(packet.src, "Time Exceeded");        //#expire
  }
  const route = lookup(packet.dst, routes);          //#ttl
  send(route.via ?? packet.dst, packet);             //#ttl
}`;

  return { host, forward, table, lookup, ttl };
};
