// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { DnsCopy } from "./copy";

export const samples = (c: DnsCopy["code"]) => {

const stub = `// ${c.deviceAsks}
const answer = await query("1.1.1.1", { name, type: "A" }); //#ask

// ${c.thenConnects}
const socket = connect(answer.address, 443);                //#answer`;

const resolver = `// ${c.emptyCache}
async function resolve(name) {
  let reply = await ask("a.root-servers.net", name); //#root
  // ${c.rootSays}       //#root
  reply = await ask(reply.referral, name);           //#tld
  // ${c.tldSays}         //#tld
  reply = await ask(reply.referral, name);           //#auth
  cache.set(name, reply.answer, reply.ttl);         //#answer
  return reply.answer;                               //#answer
}`;

// Each record line is tagged r0, r1, ... in the same order as ZONE in zone.ts.
const zoneFile = `$ORIGIN shop.com.
@      300   IN  A      203.0.113.7        //#r0
@      300   IN  AAAA   2001:db8::7        //#r1
@      3600  IN  MX     10 mail.shop.com.  //#r2
www    300   IN  CNAME  shop.com.          //#r3
mail   300   IN  A      203.0.113.25       //#r4
api    60    IN  A      203.0.113.40       //#r5
api    60    IN  A      203.0.113.41       //#r6`;

const lookup = `function lookup(name, type) {
  const rows = zone.filter((r) => r.name === name);
  const hits = rows.filter((r) => r.type === type);     //#hit
  if (hits.length) return hits;                          //#hit
  const alias = rows.find((r) => r.type === "CNAME");   //#cname
  if (alias) return [alias, ...lookup(alias.value, type)]; //#cname
  if (rows.length) return [];  // ${c.nameNoType} //#nodata
  throw new Error("NXDOMAIN"); // ${c.noSuchName}               //#nx
}`;

const cache = `async function lookup(name) {
  const hit = cache.get(name);                            //#check
  if (hit && Date.now() < hit.expires) {                  //#check
    return hit.address;                                   //#hit
  }
  cache.delete(name);                                     //#expire
  const { address, ttl } = await walkFromRoot(name);      //#miss
  cache.set(name, { address, expires: Date.now() + ttl * 1000 }); //#store
  return address;                                         //#miss
}`;

const ttl = `// ${c.atHost}
setRecord("shop.com", "A", "203.0.113.7", { ttl });   //#ttl

// ${c.later}
setRecord("shop.com", "A", "198.51.100.20", { ttl }); //#move

// ${c.everyResolver}
if (Date.now() < cached.expires) return cached.address; //#hit
return (await walkFromRoot("shop.com")).address;        //#miss`;

  return { stub, resolver, zoneFile, lookup, cache, ttl };
};
