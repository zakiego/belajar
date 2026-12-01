// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const lz77 = `function lz77(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {                       //#scan
    const { dist, len } = longestMatch(text, i);  //#scan
    if (len >= 3) {                               //#match
      out.push({ dist, len }); // go back, copy   //#match
      i += len;                                   //#match
    } else {
      out.push(text[i]);       // just the letter //#literal
      i += 1;                                     //#literal
    }
  }
  return out;
}`;

export const gzip = `// the real thing, built into the browser
const stream = new Blob([text]).stream()
  .pipeThrough(new CompressionStream("gzip"));    //#gzip
const gz = await new Response(stream).arrayBuffer(); //#gzip`;

export const match = `function longestMatch(text, i) {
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

export const decode = `let out = "";
for (const t of tokens) {
  if (typeof t === "string") out += t;              //#unliteral
  else for (let k = 0; k < t.len; k++)              //#copy
    out += out[out.length - t.dist];                //#copy
}`;

export const entropy = `const page = renderHtml(products);                //#html
const noise = crypto.getRandomValues(new Uint8Array(page.length)); //#random
const packed = await gzip(page);                  //#twice

await gzip(page);   // shrinks: tags and words repeat      //#html
await gzip(noise);  // grows: no repeats to point back to  //#random
await gzip(packed); // grows: the repeats are already gone //#twice`;

export const server = `app.get("/", (req, res) => {
  const page = render("index.html");
  const accepts = req.headers["accept-encoding"] ?? "";  //#accept
  if (accepts.includes("gzip")) {                        //#accept
    res.setHeader("Content-Encoding", "gzip");           //#gzip
    res.setHeader("Vary", "Accept-Encoding");            //#gzip
    return res.send(zlib.gzipSync(page));                //#gzip
  }
  res.send(page);                                        //#plain
});`;

export const client = `// the browser adds Accept-Encoding for you
const res = await fetch("/");                     //#request
// and unzips the body before you read it
const html = await res.text();                    //#unpack`;
