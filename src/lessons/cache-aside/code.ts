// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CacheAsideCopy } from "./copy";

export const samples = (c: CacheAsideCopy["code"]) => {

const read = `async function getProduct(id) {
  const key = \`product:\${id}\`;
  const cached = await redis.get(key); // ${c.tryCache}  //#check,hit,miss
  if (cached) return JSON.parse(cached);                  //#hit
  // ${c.miss}
  const row = await db.query(                             //#db
    "SELECT * FROM products WHERE id = $1", [id]);        //#db
  // ${c.keep}
  await redis.set(key, JSON.stringify(row), "EX", 60);    //#fill
  return row;                                             //#fill
}`;

const write = `async function setPrice(id, price) {
  // ${c.writeDb}
  await db.query(                                         //#write
    "UPDATE products SET price = $1 WHERE id = $2",       //#write
    [price, id]);                                         //#write
  await redis.del(\`product:\${id}\`); // ${c.dropKey}   //#del
}`;

const lock = `async function getProduct(id) {
  const key = \`product:\${id}\`;
  const cached = await redis.get(key);                    //#off,on
  if (cached) return JSON.parse(cached);
  // ${c.onlyOne}
  const got = await redis.set(\`lock:\${key}\`, 1, "NX", "PX", 2000); //#on
  if (!got) {                                             //#on
    await sleep(5); // ${c.others}   //#on
    return getProduct(id);                                //#on
  }
  const row = await db.query("SELECT …", [id]);           //#off,on
  await redis.set(key, JSON.stringify(row), "EX", 60);    //#off,on
  await redis.del(\`lock:\${key}\`);                        //#on
  return row;
}`;

  return { read, write, lock };
};
