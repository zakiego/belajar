// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { WebsocketsCopy } from "./copy";

export const samples = (c: WebsocketsCopy["code"]) => {

const client = `// ${c.runsHandshake}
const ws = new WebSocket("wss://chat.test/room"); //#request
// ${c.checksAccept} //#check
ws.onopen = () => ws.send("hello");               //#open
ws.onmessage = (e) => console.log(e.data);        //#open`;

const server = `const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"; //#accept

server.on("upgrade", (req, socket) => {            //#request
  const key = req.headers["sec-websocket-key"];    //#request
  const accept = base64(sha1(key + GUID));         //#accept
  socket.write(                                    //#switch
    "HTTP/1.1 101 Switching Protocols\\r\\n" +       //#switch
    "Upgrade: websocket\\r\\nConnection: Upgrade\\r\\n" + //#switch
    \`Sec-WebSocket-Accept: \${accept}\\r\\n\\r\\n\`,   //#switch
  );
  // ${c.staysOpen}               //#open
});`;

const chatClient = `const ws = new WebSocket("wss://chat.test/room");

form.onsubmit = () => ws.send(input.value);       //#send
ws.onmessage = (e) => addLine(e.data);            //#receive`;

const chatServer = `wss.on("connection", (ws) => {
  ws.on("message", (data) => {                     //#relay
    for (const peer of wss.clients) {              //#relay
      if (peer !== ws) peer.send(data);            //#relay
    }
  });
});

// ${c.nobodyAsked}
match.on("goal", (score) => {                      //#push
  for (const peer of wss.clients) peer.send(score); //#push
});`;

const frame = `function frame(text, fromBrowser) {
  const payload = new TextEncoder().encode(text);  //#payload
  const head = [0x81];       // FIN + opcode 1 (text) //#fin
  head.push((fromBrowser ? 0x80 : 0) | payload.length); //#len
  if (!fromBrowser) return [...head, ...payload];  //#server

  const mask = crypto.getRandomValues(new Uint8Array(4)); //#mask
  const masked = payload.map((b, i) => b ^ mask[i % 4]);  //#mask
  return [...head, ...mask, ...masked];            //#client
}`;

const compare = `// ${c.polling}
setInterval(async () => {                          //#poll
  const res = await fetch("/messages?since=" + last); //#poll
  show(await res.json());                          //#poll
}, 5000);                                          //#poll

// ${c.longPolling}
while (true) {                                     //#long
  const res = await fetch("/messages/wait");       //#long
  show(await res.json());                          //#long
}

// ${c.websocket}
const ws = new WebSocket("wss://chat.test/room");  //#ws
ws.onmessage = (e) => show(e.data);                //#ws`;

  return { client, server, chatClient, chatServer, frame, compare };
};
