// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const page = `// running on https://app.test
try {
  const res = await fetch("https://api.test/me"); //#send
  const user = await res.json();                  //#read
} catch (err) {
  // TypeError: Failed to fetch                   //#blocked
}`;

export const server = `// running on https://api.test
app.get("/me", (req, res) => {                    //#handler
  // req.headers.origin is "https://app.test"     //#send
  res.set("Access-Control-Allow-Origin", "https://app.test"); //#allow
  res.json({ name: "Ana", plan: "pro" });         //#handler
});`;

export const check = `// built into the browser, for every cross-origin response
const allowed = res.headers.get("Access-Control-Allow-Origin"); //#check
if (allowed !== "*" && allowed !== page.origin) {               //#check
  throw new TypeError("Failed to fetch");                       //#blocked
}
return res; // now the page can read it                         //#pass`;

export const origin = `// an origin is scheme + host + port. The path doesn't count
function sameOrigin(a, b) {
  const x = new URL(a);
  const y = new URL(b);
  return x.protocol === y.protocol   //#scheme
    && x.hostname === y.hostname     //#host
    && x.port === y.port;            //#port
}
// new URL() turns a default port (443, 80) into ""`;

export const preflightPage = `// running on https://app.test
await fetch("https://api.test/notes/1", {
  method: "PUT",                                    //#put,method
  headers: { "Content-Type": "application/json" },  //#put,ctype
  body: JSON.stringify({ text: "hi" }),             //#put
});`;

export const preflightServer = `app.options("/notes/:id", (req, res) => {    //#options
  res.set("Access-Control-Allow-Origin", "https://app.test"); //#origin
  res.set("Access-Control-Allow-Methods", "GET, PUT");         //#methods
  res.set("Access-Control-Allow-Headers", "Content-Type");     //#headers
  res.status(204).end();                           //#options
});

app.put("/notes/:id", (req, res) => {             //#real
  res.set("Access-Control-Allow-Origin", "https://app.test"); //#real
  res.json(save(req.params.id, req.body));        //#real
});`;

export const credsPage = `// cookies stay home unless you ask for them
await fetch("https://api.test/me", {
  credentials: "include",                         //#include
});`;

export const credsServer = `// * is not allowed once cookies are involved
res.set("Access-Control-Allow-Origin", "https://app.test"); //#exact
res.set("Access-Control-Allow-Credentials", "true");          //#creds`;
