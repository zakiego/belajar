// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { TcpCopy } from "./copy";

export const samples = (c: TcpCopy["code"]) => {
const app = `import net from "node:net";

// ${c.connectRuns}
const sock = net.connect(80, "shop.test");       //#syn,synack,ack
sock.on("connect", () => {                        //#ack
  sock.write("GET /");                            //#data
});`;

const handshake = `// ${c.client}
const x = randomSeq();                            //#syn
send({ flags: "SYN", seq: x });                   //#syn

// ${c.server}
const y = randomSeq();                            //#synack
send({ flags: "SYN+ACK", seq: y, ack: x + 1 });   //#synack

// ${c.bothEstablished}
send({ flags: "ACK", seq: x + 1, ack: y + 1 });   //#ack

// ${c.dataCounts}
send({ seq: x + 1, data: "GET /" });              //#data`;

const sender = `const MSS = 4; // ${c.mssTiny}

for (let off = 0; off < data.length; off += MSS) { //#split
  const seq = next + off;                          //#split
  send({ seq, data: data.slice(off, off + MSS) }); //#send
  timer.start(seq);                                //#send
}

on("ack", (ack) => {                               //#ack
  timer.clearBelow(ack);                           //#done
  if (ack > lastAck) { lastAck = ack; dups = 0; }  //#ack
  else if (++dups === 3) resend(ack);              //#fast
});
on("timeout", (seq) => resend(seq));               //#rto`;

const receiverCode = `on("segment", (seg) => {                   //#recv
  buffer.set(seg.seq, seg.data);           //#recv
  while (buffer.has(next)) {               //#fill
    const data = buffer.take(next);        //#fill
    app.push(data);                        //#fill
    next += data.length;                   //#fill
  }
  send({ ack: next }); // ${c.nextByte}  //#ackout
});`;

  return { app, handshake, sender, receiver: receiverCode, reorder: receiverCode };
};
