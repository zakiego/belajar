// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { JwtCopy } from "./copy";

export const samples = (c: JwtCopy["code"]) => {
const client1 = `const res = await fetch("/login", {   //#send
  method: "POST",                              //#send
  body: JSON.stringify({ email, password }),   //#send
});
const { token } = await res.json();            //#store
localStorage.setItem("token", token);          //#store

const me = await fetch("/me", {                //#request
  headers: { Authorization: \`Bearer \${token}\` }, //#request
});
const user = await me.json();                  //#data`;

const server1 = `app.post("/login", async (req, res) => {   //#send
  const user = await db.findUser(req.body.email);  //#check
  const ok = await bcrypt.compare(req.body.password, user.hash); //#check
  if (!ok) return res.status(401).end();
  const token = jwt.sign({ sub: user.id, email: user.email }, SECRET, { expiresIn: "15m" }); //#sign
  res.json({ token });                         //#store
});

app.get("/me", (req, res) => {                 //#request
  const token = req.headers.authorization.split(" ")[1]; //#request
  const claims = jwt.verify(token, SECRET);    //#verify
  res.json(claims);                            //#data
});`;

const signup = `const salt = await bcrypt.genSalt(10);          //#salt
const hash = await bcrypt.hash(password, salt); //#hash
await db.insert({ email, hash });               //#store`;

const compare = `const user = await db.findUser(email);         //#login
const ok = await bcrypt.compare(attempt, user.hash); //#login

// ${c.insideCompare}
const salt = user.hash.slice(0, 29);             //#rehash
const again = await bcrypt.hash(attempt, salt);  //#rehash
return again === user.hash;                      //#equal`;

const sign = `const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" })); //#h
const payload = base64url(JSON.stringify({ sub: "42", name, role })); //#p
const signature = hmacSha256(\`\${header}.\${payload}\`, SECRET); //#s
const token = \`\${header}.\${payload}.\${signature}\`; //#t`;

const verify = `function verify(token) {
  const [header, payload, signature] = token.split("."); //#split
  const expected = hmacSha256(\`\${header}.\${payload}\`, SECRET); //#recompute
  if (signature !== expected) {                 //#compare
    throw new Error("invalid signature");       //#reject
  }
  return JSON.parse(base64url.decode(payload)); //#ok
}`;

const expServer = `const claims = verify(token);
if (Date.now() / 1000 > claims.exp) {          //#exp
  return res.status(401).json({ error: "jwt expired" }); //#expired
}
res.json(claims);                              //#valid`;

const expClient = `if (res.status === 401) {                    //#expired
  // ${c.refreshCookie}
  const r = await fetch("/refresh", { method: "POST", credentials: "include" }); //#refresh
  const { token } = await r.json();            //#refresh
  localStorage.setItem("token", token);        //#refresh
}`;

  return { client1, server1, signup, compare, sign, verify, expServer, expClient };
};
