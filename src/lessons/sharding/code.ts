// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ShardingCopy } from "./copy";

export const samples = (c: ShardingCopy["code"]) => {

const router = `// ${c.routeBy}
const shardFor = (userId) => shards[murmur3(userId) % shards.length]; //#route,read

async function insertUser(user) {
  const db = shardFor(user.id);                                  //#route
  await db.query("INSERT INTO users VALUES ($1, $2)", [user.id, user.name]); //#route
}

async function getUser(id) {
  return shardFor(id).query("SELECT * FROM users WHERE id = $1", [id]); //#read
}

// ${c.noKey}
async function findByName(name) {
  const parts = await Promise.all(shards.map((db) =>              //#scatter
    db.query("SELECT * FROM users WHERE name = $1", [name])));     //#scatter
  return parts.flatMap((p) => p.rows);                             //#scatter
}`;

const split = `// ${c.range}
function rangeShard(id, shards) {
  return Math.min(Math.floor((id - 1) / 50), shards - 1);  //#range
}

// ${c.hash}
function hashShard(id, shards) {
  return murmur3(id) % shards;                             //#hash
}`;

const queries = `-- ${c.oneShard}                       //#key
SELECT * FROM users WHERE id = 7;                          //#key

-- ${c.allShards}                     //#name,top
SELECT * FROM users WHERE name = 'Dewi';                   //#name
SELECT * FROM users ORDER BY created_at DESC LIMIT 10;     //#top

-- ${c.colocated}    //#join
SELECT * FROM users u JOIN orders o ON o.user_id = u.id    //#join
WHERE u.id = 7;                                            //#join`;

  return { router, split, queries };
};
