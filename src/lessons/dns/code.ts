// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const stub = `// your device asks one resolver, like 1.1.1.1
const answer = await query("1.1.1.1", { name, type: "A" }); //#ask

// then it connects to the address it got back
const socket = connect(answer.address, 443);                //#answer`;

export const resolver = `// the resolver, with nothing in its cache
async function resolve(name) {
  let reply = await ask("a.root-servers.net", name); //#root
  // root: "I don't know, ask the .com servers"       //#root
  reply = await ask(reply.referral, name);           //#tld
  // .com: "ask the domain's own name server"         //#tld
  reply = await ask(reply.referral, name);           //#auth
  cache.set(name, reply.answer, reply.ttl);         //#answer
  return reply.answer;                               //#answer
}`;

// Each record line is tagged r0, r1, ... in the same order as ZONE in zone.ts.
export const zoneFile = `$ORIGIN shop.com.
@      300   IN  A      203.0.113.7        //#r0
@      300   IN  AAAA   2001:db8::7        //#r1
@      3600  IN  MX     10 mail.shop.com.  //#r2
www    300   IN  CNAME  shop.com.          //#r3
mail   300   IN  A      203.0.113.25       //#r4
api    60    IN  A      203.0.113.40       //#r5
api    60    IN  A      203.0.113.41       //#r6`;

export const lookup = `function lookup(name, type) {
  const rows = zone.filter((r) => r.name === name);
  const hits = rows.filter((r) => r.type === type);     //#hit
  if (hits.length) return hits;                          //#hit
  const alias = rows.find((r) => r.type === "CNAME");   //#cname
  if (alias) return [alias, ...lookup(alias.value, type)]; //#cname
  if (rows.length) return [];  // the name exists, not the type //#nodata
  throw new Error("NXDOMAIN"); // no such name               //#nx
}`;

export const cache = `async function lookup(name) {
  const hit = cache.get(name);                            //#check
  if (hit && Date.now() < hit.expires) {                  //#check
    return hit.address;                                   //#hit
  }
  cache.delete(name);                                     //#expire
  const { address, ttl } = await walkFromRoot(name);      //#miss
  cache.set(name, { address, expires: Date.now() + ttl * 1000 }); //#store
  return address;                                         //#miss
}`;

export const ttl = `// at your DNS host
setRecord("shop.com", "A", "203.0.113.7", { ttl });   //#ttl

// later: move the site to a new server
setRecord("shop.com", "A", "198.51.100.20", { ttl }); //#move

// every resolver that cached the old answer
if (Date.now() < cached.expires) return cached.address; //#hit
return (await walkFromRoot("shop.com")).address;        //#miss`;
