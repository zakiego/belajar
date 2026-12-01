// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const login = `app.post("/login", async (req, res) => {
  const { name, password } = req.body;
  const sql = "SELECT id, name, role FROM users " +      //#glue
    "WHERE name = '" + name + "' AND password = '" + password + "'"; //#glue
  const rows = await db.query(sql);                     //#run
  if (rows.length === 0) return res.status(401).end();  //#fail
  req.session.user = rows[0];                           //#ok
  res.redirect("/dashboard");                           //#ok
});`;

export const search = `app.get("/search", async (req, res) => {
  const sql = "SELECT name, price FROM products " +     //#glue
    "WHERE name LIKE '%" + req.query.q + "%'";          //#glue
  const rows = await db.query(sql);                     //#run
  res.render("results", { rows });                      //#rows
});`;

export const unsafe = `const { password } = req.body;                 //#send
// glued: your text becomes part of the SQL
const sql = "SELECT id, name, role FROM users " +  //#glue
  "WHERE name = 'admin' AND password = '" + password + "'"; //#glue
const rows = db.prepare(sql).all();             //#run`;

export const safe = `const { password } = req.body;
// parameters: the SQL has a ? where the value goes
const stmt = db.prepare("SELECT id, name, role FROM users " + //#param
  "WHERE name = 'admin' AND password = ?");     //#param
const rows = stmt.all(password);                //#bind
if (rows.length === 0) return res.status(401).end(); //#reject`;
