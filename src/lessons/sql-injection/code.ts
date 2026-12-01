// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { SqlInjectionCopy } from "./copy";

export const samples = (c: SqlInjectionCopy["code"]) => {
const login = `app.post("/login", async (req, res) => {
  const { name, password } = req.body;
  const sql = "SELECT id, name, role FROM users " +      //#glue
    "WHERE name = '" + name + "' AND password = '" + password + "'"; //#glue
  const rows = await db.query(sql);                     //#run
  if (rows.length === 0) return res.status(401).end();  //#fail
  req.session.user = rows[0];                           //#ok
  res.redirect("/dashboard");                           //#ok
});`;

const search = `app.get("/search", async (req, res) => {
  const sql = "SELECT name, price FROM products " +     //#glue
    "WHERE name LIKE '%" + req.query.q + "%'";          //#glue
  const rows = await db.query(sql);                     //#run
  res.render("results", { rows });                      //#rows
});`;

const unsafe = `const { password } = req.body;                 //#send
// ${c.glued}
const sql = "SELECT id, name, role FROM users " +  //#glue
  "WHERE name = 'admin' AND password = '" + password + "'"; //#glue
const rows = db.prepare(sql).all();             //#run`;

const safe = `const { password } = req.body;
// ${c.params}
const stmt = db.prepare("SELECT id, name, role FROM users " + //#param
  "WHERE name = 'admin' AND password = ?");     //#param
const rows = stmt.all(password);                //#bind
if (rows.length === 0) return res.status(401).end(); //#reject`;

  return { login, search, unsafe, safe };
};
