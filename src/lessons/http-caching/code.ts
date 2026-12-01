// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { HttpCachingCopy } from "./copy";

export const samples = (c: HttpCachingCopy["code"]) => {

const server = `app.get("/app.css", (req, res) => {
  const etag = \`"\${hash(css)}"\`;                   //#send,304
  if (req.headers["if-none-match"] === etag) {      //#304
    return res.status(304).end(); // ${c.noBody}        //#304
  }
  res.set("Cache-Control", "max-age=60");           //#send
  res.set("ETag", etag);                            //#send
  res.send(css);                                    //#send
});`;

const cache = `// ${c.whatCacheDoes}
async function load(url) {
  const hit = cache.get(url);                       //#miss,fresh,stale
  if (!hit) return fetch(url);                      //#miss
  if (hit.age < hit.maxAge) return hit.body;        //#fresh
  const res = await fetch(url, {                    //#stale
    headers: { "If-None-Match": hit.etag },         //#stale
  });
  if (res.status === 304) return hit.body;          //#304
  return res.body;
}`;

const rules = `// ${c.headerCameWith}
switch (header) {
  case "max-age=60":                          //#maxage
    if (age < 60) return cached.body;         //#fresh
    return revalidate(cached);                //#stale
  case "no-cache":                            //#nocache
    return revalidate(cached);                //#nocache
  case "no-store":                            //#nostore
    return fetch(url); // ${c.keepsNoCopy}       //#nostore
  case "max-age=31536000, immutable":         //#immutable
    return cached.body;                       //#immutable
}`;

const revalidate = `async function revalidate(cached) {
  const res = await fetch(url, {                //#reval
    headers: { "If-None-Match": cached.etag },  //#reval
  });
  if (res.status === 304) return cached.body;   //#304
  return res.body; // ${c.newFile}     //#200
}`;

const build = `// ${c.atBuild}
const hash = contentHash(css).slice(0, 8);      //#hash
const name = \`app.\${hash}.css\`;                //#hash
write(\`dist/assets/\${name}\`, css);             //#hash
html = html.replace("app.css", name);           //#link`;

const serve = `// ${c.keepYear}
app.use("/assets", express.static("dist/assets", { //#immutable
  maxAge: "1y", immutable: true,                     //#immutable
}));

// ${c.htmlChecks}
app.get("/", (req, res) => {                         //#html
  res.set("Cache-Control", "no-cache");              //#html
  res.sendFile("dist/index.html");                   //#html
});`;

  return { server, cache, rules, revalidate, build, serve };
};
