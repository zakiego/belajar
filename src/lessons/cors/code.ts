// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CorsCopy } from "./copy";

export const samples = (c: CorsCopy["code"]) => {
const page = `// ${c.onApp}
try {
  const res = await fetch("https://api.test/me"); //#send
  const user = await res.json();                  //#read
} catch (err) {
  // TypeError: Failed to fetch                   //#blocked
}`;

const server = `// ${c.onApi}
app.get("/me", (req, res) => {                    //#handler
  // ${c.originIs}     //#send
  res.set("Access-Control-Allow-Origin", "https://app.test"); //#allow
  res.json({ name: "Ana", plan: "pro" });         //#handler
});`;

const check = `// ${c.builtIn}
const allowed = res.headers.get("Access-Control-Allow-Origin"); //#check
if (allowed !== "*" && allowed !== page.origin) {               //#check
  throw new TypeError("Failed to fetch");                       //#blocked
}
return res; // ${c.nowRead}                         //#pass`;

const origin = `// ${c.originDef}
function sameOrigin(a, b) {
  const x = new URL(a);
  const y = new URL(b);
  return x.protocol === y.protocol   //#scheme
    && x.hostname === y.hostname     //#host
    && x.port === y.port;            //#port
}
// ${c.defaultPort}`;

const preflightPage = `// ${c.onApp}
await fetch("https://api.test/notes/1", {
  method: "PUT",                                    //#put,method
  headers: { "Content-Type": "application/json" },  //#put,ctype
  body: JSON.stringify({ text: "hi" }),             //#put
});`;

const preflightServer = `app.options("/notes/:id", (req, res) => {    //#options
  res.set("Access-Control-Allow-Origin", "https://app.test"); //#origin
  res.set("Access-Control-Allow-Methods", "GET, PUT");         //#methods
  res.set("Access-Control-Allow-Headers", "Content-Type");     //#headers
  res.status(204).end();                           //#options
});

app.put("/notes/:id", (req, res) => {             //#real
  res.set("Access-Control-Allow-Origin", "https://app.test"); //#real
  res.json(save(req.params.id, req.body));        //#real
});`;

const credsPage = `// ${c.cookiesHome}
await fetch("https://api.test/me", {
  credentials: "include",                         //#include
});`;

const credsServer = `// ${c.starNotAllowed}
res.set("Access-Control-Allow-Origin", "https://app.test"); //#exact
res.set("Access-Control-Allow-Credentials", "true");          //#creds`;

  return { page, server, check, origin, preflightPage, preflightServer, credsPage, credsServer };
};
