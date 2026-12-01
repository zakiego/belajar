// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { UdpCopy } from "./copy";

export const samples = (c: UdpCopy["code"]) => {

const client = `const sock = dgram.createSocket("udp4");

function ask(query, tries = 3) {
  sock.send(query, 53, "1.1.1.1");                 //#send,retry
  const timer = setTimeout(() => {                 //#lost
    // ${c.retryAfter}
    if (tries > 1) ask(query, tries - 1);          //#retry
  }, 2000);                                        //#lost
  sock.once("message", (answer) => {               //#answer
    clearTimeout(timer);                           //#answer
    use(answer);                                   //#answer
  });
}`;

const server = `const sock = dgram.createSocket("udp4");
sock.bind(53);                                     //#recv
// ${c.noAccept}
sock.on("message", (query, from) => {              //#recv
  const answer = lookup(query);                    //#reply
  sock.send(answer, from.port, from.address);      //#reply
});`;

const header = `// ${c.noHandshake}
const header = Buffer.alloc(8);
header.writeUInt16BE(srcPort, 0);                  //#ports
header.writeUInt16BE(dstPort, 2);                  //#ports
header.writeUInt16BE(8 + data.length, 4);          //#length
header.writeUInt16BE(checksum(ips, header, data), 6); //#sum
send(Buffer.concat([header, data]));               //#data`;

const receive = `// ${c.eachLands}
udp.on("message", (msg) => show(msg));             //#udp

// ${c.inOrder}
tcp.on("data", (chunk) => show(chunk));            //#tcp`;

const game = `let latest = 0;
udp.on("message", (msg) => {
  const { seq, state } = decode(msg);              //#udp
  // ${c.olderThanDrawn}
  if (seq <= latest) return;                       //#late
  latest = seq;                                    //#udp
  draw(state);                                     //#udp
});`;

  return { client, server, header, receive, game };
};
