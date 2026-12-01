// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { SqlJoinsCopy } from "./copy";

export const samples = (c: SqlJoinsCopy["code"]) => {

const query = `SELECT u.name, o.item
FROM users u
INNER JOIN orders o ON o.user_id = u.id;`;

const loop = `// ${c.howInner}
for (const user of users) {                              //#scan
  for (const order of orders) {                          //#scan
    if (order.user_id === user.id) {                     //#match
      result.push({ name: user.name, item: order.item }); //#match
    }
  }
  // ${c.noMatch}            //#none
}
// ${c.neverMatched}   //#orphan`;

const kinds = `-- ${c.bothSides}                  //#inner
SELECT * FROM users u INNER JOIN orders o ON o.user_id = u.id; //#inner
-- ${c.allUsers}           //#left
SELECT * FROM users u LEFT JOIN orders o ON o.user_id = u.id;  //#left
-- ${c.allOrders}          //#right
SELECT * FROM users u RIGHT JOIN orders o ON o.user_id = u.id; //#right
-- ${c.everything}                 //#full
SELECT * FROM users u FULL JOIN orders o ON o.user_id = u.id;  //#full`;

const engine = `for (const u of users) {
  const matches = orders.filter((o) => o.user_id === u.id);  //#inner,left,right,full
  for (const o of matches) out.push([u, o]);                 //#inner,left,right,full
  if (!matches.length && keepUsers) out.push([u, null]);     //#left,full
}
if (keepOrders) {                                            //#right,full
  for (const o of unmatched(orders)) out.push([null, o]);    //#right,full
}`;

const filters = `SELECT u.name, o.item FROM users u
LEFT JOIN orders o ON o.user_id = u.id;                      //#none

-- ${c.filterOn}   //#on
LEFT JOIN orders o ON o.user_id = u.id AND o.item = 'Lamp';  //#on

-- ${c.filterWhere}       //#where
LEFT JOIN orders o ON o.user_id = u.id                       //#where
WHERE o.item = 'Lamp';                                       //#where

-- ${c.antiJoin}               //#null
LEFT JOIN orders o ON o.user_id = u.id                       //#null
WHERE o.id IS NULL;                                          //#null`;

  return { query, loop, kinds, engine, filters };
};
