// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const app = `import net from "node:net";

// connect() runs the whole handshake for you
const sock = net.connect(80, "shop.test");       //#syn,synack,ack
sock.on("connect", () => {                        //#ack
  sock.write("GET /");                            //#data
});`;

export const handshake = `// client
const x = randomSeq();                            //#syn
send({ flags: "SYN", seq: x });                   //#syn

// server
const y = randomSeq();                            //#synack
send({ flags: "SYN+ACK", seq: y, ack: x + 1 });   //#synack

// client: both sides are ESTABLISHED now
send({ flags: "ACK", seq: x + 1, ack: y + 1 });   //#ack

// data counts bytes from x + 1
send({ seq: x + 1, data: "GET /" });              //#data`;

export const sender = `const MSS = 4; // bytes per segment, tiny on purpose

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
  send({ ack: next }); // next byte I need  //#ackout
});`;

export const receiver = receiverCode;
export const reorder = receiverCode;
