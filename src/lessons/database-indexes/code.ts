// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const findScan = `// no index: read every row and compare
const matches = [];
for (const row of readAllRows("users")) {        //#scan
  if (row.email === email) matches.push(row);    //#match
}`;

export const findIndex = `await db.query("CREATE INDEX users_email_idx ON users (email)");

// with the index: walk the tree, then read one row
const entry = walkTree(usersEmailIdx, email);    //#walk
const row = entry && readRow(entry.rowId);       //#fetch`;

export const walk = `function findByEmail(email) {
  let page = readPage(index.root);                 //#root
  while (!page.isLeaf) {                           //#root,inner
    const i = page.keys.findIndex((k) => email < k); //#root,inner
    page = readPage(page.children[i < 0 ? page.keys.length : i]); //#root,inner
  }
  const entry = page.entries.find((e) => e.key === email); //#leaf
  if (!entry) return null;                         //#miss
  return readRow(entry.rowId);                     //#table
}`;

export const insert = `await db.query("INSERT INTO users (email) VALUES ($1)", [email]);

// what the database does for that one row
const rowId = table.append(row);                   //#table
for (const index of table.indexes) {               //#index
  const leaf = index.findLeaf(row[index.column]);  //#index
  leaf.insert(row[index.column], rowId);           //#index
  if (leaf.isOverFull()) index.split(leaf);        //#split
}`;

export const explain = `CREATE INDEX users_email_idx ON users (email);   //#email-idx
// only with "email + name"
CREATE INDEX users_name_idx ON users (name);     //#name-idx

EXPLAIN SELECT * FROM users WHERE email = 'dewi@mail.test'; //#q-email
EXPLAIN SELECT * FROM users WHERE name = 'Dewi';             //#q-name
EXPLAIN SELECT * FROM users WHERE email LIKE '%@work.test';  //#q-like`;
