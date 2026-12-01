// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const trap = `<!-- evil.test/index.html -->
<form action="https://bank.test/transfer" method="POST"> //#form
  <input type="hidden" name="to" value="mallory">         //#form
  <input type="hidden" name="amount" value="1000">        //#form
</form>
<script>
  document.forms[0].submit(); // runs as soon as it loads //#submit
</script>`;

export const bank = `app.post("/login", (req, res) => {
  const id = newSession(req.body.name);                  //#login
  // SameSite=None: sent to bank.test from any site       //#login
  res.cookie("session", id, { sameSite: "none", secure: true }); //#login
});

app.post("/transfer", (req, res) => {                     //#transfer
  const user = sessions.get(req.cookies.session);         //#transfer
  if (!user) return res.status(401).send("log in");       //#transfer
  // nothing here tells your click from evil.test's       //#transfer
  move(user, req.body.to, req.body.amount);               //#transfer
});`;

export const defenses = `res.cookie("session", id, { secure: true, sameSite }); //#samesite

// also answers GET, which is a mistake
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

export const issue = `// GET: a fresh secret, saved in your session
app.get("/transfer", (req, res) => {
  req.session.csrf = randomBytes(16).toString("hex");     //#issue
  res.render("transfer", { csrf: req.session.csrf });     //#issue
});

// POST: the form must send the same secret back
app.post("/transfer", (req, res) => {
  if (req.body.csrf !== req.session.csrf)                 //#check
    return res.status(403).send("bad token");             //#reject
  move(req.session.user, req.body.to, req.body.amount);   //#accept
});`;

export const evil = `// evil.test tries to read the bank's page first
const res = await fetch("https://bank.test/transfer", {  //#read
  credentials: "include",                                 //#read
});
// TypeError: blocked by CORS, so no token              //#read

form.csrf.value = guess;                                  //#guess
form.submit();                                            //#guess`;
