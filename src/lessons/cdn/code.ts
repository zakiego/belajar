// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CdnCopy } from "./copy";

export const samples = (c: CdnCopy["code"]) => {
const edge = `// ${c.everyEdge}
async function handle(request) {
  const cached = await cache.match(request);     //#lookup,hit
  if (cached) return cached;                     //#hit

  const res = await fetch(ORIGIN + request.path); //#miss
  await cache.put(request, res.clone());         //#store
  return res;                                    //#respond
}`;

const origin = `app.get("/logo.png", (req, res) => {            //#miss
  res.set("Cache-Control", "public, max-age=3600"); //#miss,store
  res.sendFile("logo.png");                        //#miss
});`;

const nearest = `// ${c.anycast1}
// ${c.anycast2}
const edge = edges.reduce((a, b) =>                  //#nearest
  km(you, a) < km(you, b) ? a : b);                  //#nearest

// ${c.fiber}
const rtt = (place) => 5 + km(you, place) / 70;      //#rtt
const viaEdge = rtt(edge);                           //#edge
const direct = rtt(origin);                          //#origin

// ${c.roundTrips}
const pageLoad = 4 * viaEdge;                        //#load`;

const ttlOrigin = `res.set("Cache-Control", \`public, max-age=\${MAX_AGE}\`); //#header`;

const ttlEdge = `const age = (Date.now() - copy.fetchedAt) / 1000; //#age
if (age < copy.maxAge) return copy.body;          //#fresh

copy = await fetchFromOrigin(request);            //#expired
return copy.body;                                 //#expired`;

const deploy = `// ${c.deployRun}
await writeFile("public/banner.txt", text);         //#deploy

await fetch("https://api.cdn.test/purge", {         //#purge
  method: "POST",                                    //#purge
  body: JSON.stringify({ files: ["/banner.txt"] }),  //#purge
});`;

const purgeEdge = `// ${c.normal}
const cached = await cache.match(request);        //#stale,refill
if (cached) return cached;                        //#stale
const res = await fetch(ORIGIN + request.path);   //#refill
await cache.put(request, res.clone());            //#refill

// ${c.purge}
await cache.delete("/banner.txt");                //#purge`;

  return { edge, origin, nearest, ttlOrigin, ttlEdge, deploy, purgeEdge };
};
