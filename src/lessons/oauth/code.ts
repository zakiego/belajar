// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { OauthCopy } from "./copy";

export const samples = (c: OauthCopy["code"]) => {

const app = `// ${c.appIntro}
app.get("/login", (req, res) => {                  //#login
  const state = randomString();                    //#login
  req.session.state = state;                       //#login
  res.redirect("https://photos.test/authorize?" +  //#login
    new URLSearchParams({ response_type: "code",   //#login
      client_id: CLIENT_ID, redirect_uri: CALLBACK, //#login
      scope: "profile photos.read", state }));     //#login
});

app.get("/callback", async (req, res) => {         //#code
  if (req.query.state !== req.session.state) throw 400; //#code
  const r = await fetch("https://photos.test/token", { //#token
    method: "POST",                                //#token
    body: new URLSearchParams({                    //#token
      grant_type: "authorization_code",            //#token
      code: req.query.code, redirect_uri: CALLBACK, //#token
      client_id: CLIENT_ID, client_secret: SECRET, //#token
    }),
  });
  const { access_token } = await r.json();         //#token
  const me = await fetch("https://api.photos.test/me", { //#api
    headers: { Authorization: \`Bearer \${access_token}\` }, //#api
  });
});`;

const auth = `// ${c.authIntro}
app.get("/authorize", (req, res) => {              //#authorize
  const client = clients.get(req.query.client_id); //#authorize
  if (!req.session.user) return res.render("sign-in"); //#authorize
  res.render("consent", { client, scope: req.query.scope }); //#consent
});

app.post("/authorize", (req, res) => {             //#allow
  const code = codes.issue(req.session.user, req.body); //#allow
  res.redirect(\`\${redirect_uri}?code=\${code}&state=\${state}\`); //#allow
});

app.post("/token", (req, res) => {                 //#token
  clients.check(req.body.client_id, req.body.client_secret); //#token
  const grant = codes.use(req.body.code);          //#token
  res.json({ access_token: tokens.issue(grant) }); //#token
});`;

const api = `// api.photos.test
const need = (scope) => (req, res, next) => {
  const token = tokens.find(bearer(req));           //#check
  if (!token.scope.split(" ").includes(scope)) {    //#check
    return res.status(403).json({ error: "insufficient_scope" }); //#deny
  }
  next();                                           //#allow
};

app.get("/me", need("profile"), me);               //#profile
app.get("/me/email", need("email"), email);        //#email
app.get("/photos", need("photos.read"), list);     //#pread
app.post("/photos", need("photos.write"), upload); //#pwrite`;

const pkceApp = `// ${c.beforeBrowser}
const verifier = base64url(randomBytes(32));       //#verifier
const hash = await crypto.subtle.digest("SHA-256", encode(verifier)); //#challenge
const challenge = base64url(hash);                 //#challenge
openBrowser(authorizeUrl + "&code_challenge=" + challenge + //#send
  "&code_challenge_method=S256");                  //#send

// ${c.afterRedirect}
await post("https://photos.test/token", { code, code_verifier: verifier }); //#trade`;

const pkceAuth = `// ${c.atAuthorize}
const code = codes.issue(user, { code_challenge }); //#store
res.redirect("printapp://callback?code=" + code);  //#steal

// ${c.atToken}
const grant = codes.get(req.body.code);            //#check
const hash = base64url(sha256(req.body.code_verifier)); //#check
if (hash !== grant.code_challenge) {               //#check
  return res.status(400).json({ error: "invalid_grant" }); //#reject
}
res.json({ access_token: tokens.issue(grant) });   //#issue`;

const callback = `app.get("/callback", async (req, res) => {
  const { code, state } = req.query;               //#read
  if (!state || state !== req.session.state) {     //#check
    return res.status(400).send("state mismatch"); //#reject
  }
  delete req.session.state;                        //#ok
  const { access_token } = await exchange(code);   //#ok
  req.session.user = await whoAmI(access_token);   //#ok
});`;

  return { app, auth, api, pkceApp, pkceAuth, callback };
};
