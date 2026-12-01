// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CsrfCopy } from "./copy";

export const samples = (c: CsrfCopy["code"]) => {
const trap = `<!-- evil.test/index.html -->
<form action="https://bank.test/transfer" method="POST"> //#form
  <input type="hidden" name="to" value="mallory">         //#form
  <input type="hidden" name="amount" value="1000">        //#form
</form>
<script>
  document.forms[0].submit(); // ${c.runsOnLoad} //#submit
</script>`;

const bank = `app.post("/login", (req, res) => {
  const id = newSession(req.body.name);                  //#login
  // ${c.anySite}       //#login
  res.cookie("session", id, { sameSite: "none", secure: true }); //#login
});

app.post("/transfer", (req, res) => {                     //#transfer
  const user = sessions.get(req.cookies.session);         //#transfer
  if (!user) return res.status(401).send("log in");       //#transfer
  // ${c.nothingTells}       //#transfer
  move(user, req.body.to, req.body.amount);               //#transfer
});`;

const defenses = `res.cookie("session", id, { secure: true, sameSite }); //#samesite

// ${c.alsoGet}
app.all("/transfer", (req, res) => {
  const origin = req.get("Origin");                       //#origin
  if (checkOrigin && origin && origin !== "https://bank.test") //#origin
    return res.status(403).send("wrong origin");          //#originbad
  const session = sessions.get(req.cookies.session);      //#session
  if (!session) return res.status(401).send("log in");    //#nosession
  const form = { ...req.query, ...req.body };
  if (checkToken && form.csrf !== session.csrf)           //#token
    return res.status(403).send("bad token");             //#tokenbad
  move(session.user, form.to, form.amount);               //#move
});`;

const issue = `// ${c.getSecret}
app.get("/transfer", (req, res) => {
  req.session.csrf = randomBytes(16).toString("hex");     //#issue
  res.render("transfer", { csrf: req.session.csrf });     //#issue
});

// ${c.postSame}
app.post("/transfer", (req, res) => {
  if (req.body.csrf !== req.session.csrf)                 //#check
    return res.status(403).send("bad token");             //#reject
  move(req.session.user, req.body.to, req.body.amount);   //#accept
});`;

const evil = `// ${c.triesRead}
const res = await fetch("https://bank.test/transfer", {  //#read
  credentials: "include",                                 //#read
});
// ${c.blockedCors}              //#read

form.csrf.value = guess;                                  //#guess
form.submit();                                            //#guess`;

  return { trap, bank, defenses, issue, evil };
};
