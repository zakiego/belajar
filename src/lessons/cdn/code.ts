// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const edge = `// runs on every edge server
async function handle(request) {
  const cached = await cache.match(request);     //#lookup,hit
  if (cached) return cached;                     //#hit

  const res = await fetch(ORIGIN + request.path); //#miss
  await cache.put(request, res.clone());         //#store
  return res;                                    //#respond
}`;

export const origin = `app.get("/logo.png", (req, res) => {            //#miss
  res.set("Cache-Control", "public, max-age=3600"); //#miss,store
  res.sendFile("logo.png");                        //#miss
});`;

export const nearest = `// every edge answers on the same IP (anycast),
// so the network routes you to the closest one
const edge = edges.reduce((a, b) =>                  //#nearest
  km(you, a) < km(you, b) ? a : b);                  //#nearest

// light in fiber does about 200 km per ms
const rtt = (place) => 5 + km(you, place) / 70;      //#rtt
const viaEdge = rtt(edge);                           //#edge
const direct = rtt(origin);                          //#origin

// a new HTTPS page load takes about 4 round trips
const pageLoad = 4 * viaEdge;                        //#load`;

export const ttlOrigin = `res.set("Cache-Control", \`public, max-age=\${MAX_AGE}\`); //#header`;

export const ttlEdge = `const age = (Date.now() - copy.fetchedAt) / 1000; //#age
if (age < copy.maxAge) return copy.body;          //#fresh

copy = await fetchFromOrigin(request);            //#expired
return copy.body;                                 //#expired`;

export const deploy = `// deploy.js, run by the site owner
await writeFile("public/banner.txt", text);         //#deploy

await fetch("https://api.cdn.test/purge", {         //#purge
  method: "POST",                                    //#purge
  body: JSON.stringify({ files: ["/banner.txt"] }),  //#purge
});`;

export const purgeEdge = `// a normal request
const cached = await cache.match(request);        //#stale,refill
if (cached) return cached;                        //#stale
const res = await fetch(ORIGIN + request.path);   //#refill
await cache.put(request, res.clone());            //#refill

// a purge request
await cache.delete("/banner.txt");                //#purge`;
