// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CookiesCopy } from "./copy";

export const samples = (c: CookiesCopy["code"]) => {

const client = `await fetch("/login", {                       //#send
  method: "POST",                              //#send
  body: JSON.stringify({ email, password }),   //#send
});
// ${c.nothingSaves} //#cookie

const res = await fetch("/account");           //#request
// ${c.addsHeader}  //#request
const page = await res.json();                 //#data`;

const server = `app.post("/login", async (req, res) => {      //#send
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

const setCookie = `res.cookie("sid", sid, {
  httpOnly: true,       // ${c.noDocCookie}  //#httponly
  secure: true,         // ${c.httpsOnly}          //#secure
  sameSite: "lax",      // ${c.crossSite}     //#samesite
  path: "/",                                    //#path
  domain: "shop.test",  // ${c.subdomains}   //#domain
  maxAge: 3600 * 1000,  // ${c.oneHour}              //#maxage
});`;

const rules = `function attach(cookie, req) {
  if (cookie.secure && req.scheme !== "https") return false; //#secure
  if (!hostMatches(req.host, cookie.domain)) return false;  //#domain
  if (!req.path.startsWith(cookie.path)) return false;      //#path
  if (req.crossSite) {                                       //#samesite
    if (cookie.sameSite === "strict") return false;          //#samesite
    if (cookie.sameSite === "lax") return req.isLinkClick;   //#samesite
  }
  return true;
}`;

const logout = `app.post("/logout", async (req, res) => {
  await sessions.delete(req.cookies.sid);  //#destroy
  res.clearCookie("sid");                  //#clear
  res.status(204).end();                   //#clear
});`;

const guard = `app.use(async (req, res, next) => {
  const session = await sessions.get(req.cookies.sid); //#lookup
  if (!session) return res.status(401).end();          //#reject
  req.userId = session.userId;                         //#ok
  next();                                              //#ok
});`;

  return { client, server, setCookie, rules, logout, guard };
};
