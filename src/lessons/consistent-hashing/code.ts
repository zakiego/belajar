// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ConsistentHashingCopy } from "./copy";

export const samples = (c: ConsistentHashingCopy["code"]) => {

const ring = `const ring = servers                            //#servers,add,remove
  .map((name) => ({ name, pos: hash32(name) }))  //#servers,add,remove
  .sort((a, b) => a.pos - b.pos);                 //#servers,add,remove

function serverFor(key) {
  const h = hash32(key);                          //#key,walk,many
  const next = ring.find((s) => s.pos >= h);      //#walk,many
  return next ?? ring[0]; // ${c.wrap}  //#walk,many
}`;

const mod = `function serverFor(key) {
  // ${c.everyKey}
  return servers[hash32(key) % servers.length];   //#mod
}`;

const lookup = `function serverFor(key) {
  const h = hash32(key);                          //#ring
  const next = ring.find((s) => s.pos >= h);      //#ring
  return (next ?? ring[0]).name;                  //#ring
}

function serverForModulo(key) {
  return servers[hash32(key) % servers.length];   //#mod
}`;

const vnodes = `// ${c.manySpots}
for (const name of servers) {
  for (let i = 0; i < SPOTS; i++) {                     //#many
    ring.push({ name, pos: hash32(\`\${name}#\${i}\`) });  //#many
  }
}
ring.sort((a, b) => a.pos - b.pos);                     //#one,many`;

  return { ring, mod, lookup, vnodes };
};
