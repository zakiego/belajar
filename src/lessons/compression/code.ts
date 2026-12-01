// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CompressionCopy } from "./copy";

export const samples = (c: CompressionCopy["code"]) => {

const lz77 = `function lz77(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {                       //#scan
    const { dist, len } = longestMatch(text, i);  //#scan
    if (len >= 3) {                               //#match
      out.push({ dist, len }); // ${c.goBack}   //#match
      i += len;                                   //#match
    } else {
      out.push(text[i]);       // ${c.justLetter} //#literal
      i += 1;                                     //#literal
    }
  }
  return out;
}`;

const gzip = `// ${c.realThing}
const stream = new Blob([text]).stream()
  .pipeThrough(new CompressionStream("gzip"));    //#gzip
const gz = await new Response(stream).arrayBuffer(); //#gzip`;

const match = `function longestMatch(text, i) {
  let best = { dist: 0, len: 0 };
  for (let j = Math.max(0, i - 32768); j < i; j++) { //#window
    let len = 0;
    while (text[j + len] === text[i + len]) len++;  //#compare
    if (len > best.len) best = { dist: i - j, len }; //#best
  }
  return best;
}

const m = longestMatch(text, i);
if (m.len < 3) out.push(text[i]);                  //#literal
else out.push(m);                                  //#emit`;

const decode = `let out = "";
for (const t of tokens) {
  if (typeof t === "string") out += t;              //#unliteral
  else for (let k = 0; k < t.len; k++)              //#copy
    out += out[out.length - t.dist];                //#copy
}`;

const entropy = `const page = renderHtml(products);                //#html
const noise = crypto.getRandomValues(new Uint8Array(page.length)); //#random
const packed = await gzip(page);                  //#twice

await gzip(page);   // ${c.shrinks}      //#html
await gzip(noise);  // ${c.growsNoise}  //#random
await gzip(packed); // ${c.growsPacked} //#twice`;

const server = `app.get("/", (req, res) => {
  const page = render("index.html");
  const accepts = req.headers["accept-encoding"] ?? "";  //#accept
  if (accepts.includes("gzip")) {                        //#accept
    res.setHeader("Content-Encoding", "gzip");           //#gzip
    res.setHeader("Vary", "Accept-Encoding");            //#gzip
    return res.send(zlib.gzipSync(page));                //#gzip
  }
  res.send(page);                                        //#plain
});`;

const client = `// ${c.addsAccept}
const res = await fetch("/");                     //#request
// ${c.unzipsBody}
const html = await res.text();                    //#unpack`;

  return { lz77, gzip, match, decode, entropy, server, client };
};
