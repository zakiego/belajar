// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const client = `await fetch("/login", {                       //#send
  method: "POST",                              //#send
  body: JSON.stringify({ email, password }),   //#send
});
// nothing here saves the cookie. The browser does //#cookie

const res = await fetch("/account");           //#request
// the browser adds the Cookie header by itself  //#request
const page = await res.json();                 //#data`;

export const server = `app.post("/login", async (req, res) => {      //#send
  const user = await db.checkLogin(req.body);   //#send
  const sid = crypto.randomBytes(18).toString("base64url"); //#session
  await sessions.set(sid, { userId: user.id }); //#session
  res.cookie("sid", sid, { httpOnly: true, secure: true }); //#cookie
  res.json({ ok: true });                       //#cookie
});

app.get("/account", async (req, res) => {       //#request
  const session = await sessions.get(req.cookies.sid); //#lookup
  if (!session) return res.status(401).end();   //#lookup
  res.json(await db.user(session.userId));      //#data
});`;

export const setCookie = `res.cookie("sid", sid, {
  httpOnly: true,       // no document.cookie  //#httponly
  secure: true,         // HTTPS only          //#secure
  sameSite: "lax",      // cross-site rules     //#samesite
  path: "/",                                    //#path
  domain: "shop.test",  // and its subdomains   //#domain
  maxAge: 3600 * 1000,  // 1 hour              //#maxage
});`;

export const rules = `function attach(cookie, req) {
  if (cookie.secure && req.scheme !== "https") return false; //#secure
  if (!hostMatches(req.host, cookie.domain)) return false;  //#domain
  if (!req.path.startsWith(cookie.path)) return false;      //#path
  if (req.crossSite) {                                       //#samesite
    if (cookie.sameSite === "strict") return false;          //#samesite
    if (cookie.sameSite === "lax") return req.isLinkClick;   //#samesite
  }
  return true;
}`;

export const logout = `app.post("/logout", async (req, res) => {
  await sessions.delete(req.cookies.sid);  //#destroy
  res.clearCookie("sid");                  //#clear
  res.status(204).end();                   //#clear
});`;

export const guard = `app.use(async (req, res, next) => {
  const session = await sessions.get(req.cookies.sid); //#lookup
  if (!session) return res.status(401).end();          //#reject
  req.userId = session.userId;                         //#ok
  next();                                              //#ok
});`;
