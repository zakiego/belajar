// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const client1 = `const res = await fetch("/login", {   //#send
  method: "POST",                              //#send
  body: JSON.stringify({ email, password }),   //#send
});
const { token } = await res.json();            //#store
localStorage.setItem("token", token);          //#store

const me = await fetch("/me", {                //#request
  headers: { Authorization: \`Bearer \${token}\` }, //#request
});
const user = await me.json();                  //#data`;

export const server1 = `app.post("/login", async (req, res) => {   //#send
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

export const signup = `const salt = await bcrypt.genSalt(10);          //#salt
const hash = await bcrypt.hash(password, salt); //#hash
await db.insert({ email, hash });               //#store`;

export const compare = `const user = await db.findUser(email);         //#login
const ok = await bcrypt.compare(attempt, user.hash); //#login

// what compare() does inside
const salt = user.hash.slice(0, 29);             //#rehash
const again = await bcrypt.hash(attempt, salt);  //#rehash
return again === user.hash;                      //#equal`;

export const sign = `const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" })); //#h
const payload = base64url(JSON.stringify({ sub: "42", name, role })); //#p
const signature = hmacSha256(\`\${header}.\${payload}\`, SECRET); //#s
const token = \`\${header}.\${payload}.\${signature}\`; //#t`;

export const verify = `function verify(token) {
  const [header, payload, signature] = token.split("."); //#split
  const expected = hmacSha256(\`\${header}.\${payload}\`, SECRET); //#recompute
  if (signature !== expected) {                 //#compare
    throw new Error("invalid signature");       //#reject
  }
  return JSON.parse(base64url.decode(payload)); //#ok
}`;

export const expServer = `const claims = verify(token);
if (Date.now() / 1000 > claims.exp) {          //#exp
  return res.status(401).json({ error: "jwt expired" }); //#expired
}
res.json(claims);                              //#valid`;

export const expClient = `if (res.status === 401) {                    //#expired
  // the refresh token lives in an httpOnly cookie
  const r = await fetch("/refresh", { method: "POST", credentials: "include" }); //#refresh
  const { token } = await r.json();            //#refresh
  localStorage.setItem("token", token);        //#refresh
}`;
