// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { QuicCopy } from "./copy";

export const samples = (c: QuicCopy["code"]) => {

const quic = `// ${c.firstFlight}
send(initial({ clientHello, keyShare }));           //#initial
const hello = await receive(); // ServerHello, cert, Finished //#server
const keys = derive(hello.keyShare, myKey);         //#server
send(oneRtt(keys, [finished, "GET /"]));            //#request

// ${c.nextVisit}
send(initial({ clientHello, ticket }),              //#zero
     zeroRtt(ticket.keys, "GET /"));                //#zero`;

const tcp = `await tcp.connect();   // ${c.oneRtt}      //#tcp
await tls.handshake(); // ${c.tlsRtt}  //#tcp
send("GET /");         // ${c.afterTwo}  //#tcp`;

const streams = `// ${c.oneStream}
tcp.on("data", (bytes) => {
  for (const frame of h2.parse(bytes)) deliver(frame);  //#tcp
});

// ${c.perStream}
quic.on("stream", (stream) => {
  stream.on("data", (bytes) => deliver(stream.id, bytes)); //#quic
});`;

const lookup = `// ${c.tuple}
function onTcp(seg) {
  const key = \`\${seg.src} → \${seg.dst}\`;          //#tcp
  const conn = conns.get(key);                     //#tcp
  if (!conn) return sendReset(); // ${c.noKey}  //#tcpmiss
}

// ${c.byId}
function onQuic(packet) {
  const conn = conns.get(packet.dcid);             //#quic
  if (packet.from !== conn.path) {                 //#moved
    sendPathChallenge(conn, packet.from);          //#moved
  }
}`;

  return { quic, tcp, streams, lookup };
};
