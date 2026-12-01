// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { DatabaseIndexesCopy } from "./copy";

export const samples = (c: DatabaseIndexesCopy["code"]) => {
const findScan = `// ${c.noIndex}
const matches = [];
for (const row of readAllRows("users")) {        //#scan
  if (row.email === email) matches.push(row);    //#match
}`;

const findIndex = `await db.query("CREATE INDEX users_email_idx ON users (email)");

// ${c.withIndex}
const entry = walkTree(usersEmailIdx, email);    //#walk
const row = entry && readRow(entry.rowId);       //#fetch`;

const walk = `function findByEmail(email) {
  let page = readPage(index.root);                 //#root
  while (!page.isLeaf) {                           //#root,inner
    const i = page.keys.findIndex((k) => email < k); //#root,inner
    page = readPage(page.children[i < 0 ? page.keys.length : i]); //#root,inner
  }
  const entry = page.entries.find((e) => e.key === email); //#leaf
  if (!entry) return null;                         //#miss
  return readRow(entry.rowId);                     //#table
}`;

const insert = `await db.query("INSERT INTO users (email) VALUES ($1)", [email]);

// ${c.whatDbDoes}
const rowId = table.append(row);                   //#table
for (const index of table.indexes) {               //#index
  const leaf = index.findLeaf(row[index.column]);  //#index
  leaf.insert(row[index.column], rowId);           //#index
  if (leaf.isOverFull()) index.split(leaf);        //#split
}`;

const explain = `CREATE INDEX users_email_idx ON users (email);   //#email-idx
// ${c.onlyBoth}
CREATE INDEX users_name_idx ON users (name);     //#name-idx

EXPLAIN SELECT * FROM users WHERE email = 'dewi@mail.test'; //#q-email
EXPLAIN SELECT * FROM users WHERE name = 'Dewi';             //#q-name
EXPLAIN SELECT * FROM users WHERE email LIKE '%@work.test';  //#q-like`;

  return { findScan, findIndex, walk, insert, explain };
};
