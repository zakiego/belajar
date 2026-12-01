// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const proxy = `const servers = ["10.0.0.11", "10.0.0.12", "10.0.0.13"];
let next = 0;

http.createServer((req, res) => {               //#listen
  const host = servers[next];                     //#pick
  next = (next + 1) % servers.length;             //#pick
  const upstream = http.request({                 //#forward
    host, port: 8080, path: req.url, method: req.method, //#forward
    headers: { ...req.headers, "x-forwarded-for": req.socket.remoteAddress }, //#forward
  }, (reply) => {
    res.writeHead(reply.statusCode, reply.headers); //#respond
    reply.pipe(res);                              //#respond
  });
  req.pipe(upstream);                             //#forward
}).listen(80);                                    //#listen`;

export const algorithms = `// take turns, one after another
function roundRobin(servers) {                 //#rr
  return servers[count++ % servers.length];    //#rr
}

// the server with the fewest open requests
function leastConnections(servers) {           //#lc
  return servers.reduce((a, b) => (b.open < a.open ? b : a)); //#lc
}

// the same visitor always lands on the same server
function ipHash(servers, ip) {                 //#hash
  return servers[fnv1a(ip) % servers.length];  //#hash
}`;

export const health = `setInterval(async () => {
  for (const s of servers) {                     //#check
    const res = await fetch(\`http://\${s.host}/health\`).catch(() => null); //#check
    s.healthy = res?.ok ?? false;                //#mark
  }
}, 5000);

function pick() {
  const pool = servers.filter((s) => s.healthy); //#pool
  if (pool.length === 0) return null;            //#none
  return pool[count++ % pool.length];            //#pool
}

// a server that died since the last check
const reply = await forward(pick(), req).catch(() => 502); //#fail`;

export const memory = `const sessions = new Map(); // in this server's memory

app.post("/cart", (req, res) => {
  const cart = sessions.get(req.cookies.sid) ?? []; //#add
  sessions.set(req.cookies.sid, [...cart, req.body.item]); //#add
});

app.get("/cart", (req, res) => {
  res.json(sessions.get(req.cookies.sid) ?? []); //#miss,sticky,crash
});`;

export const sticky = `// sticky sessions: the load balancer pins you to one server
const host = req.cookies.lb ?? pick();            //#sticky
res.setHeader("Set-Cookie", \`lb=\${host}\`);       //#sticky`;

export const store = `// a shared store: every server reads the same Redis
const key = \`cart:\${req.cookies.sid}\`;            //#set,get
const cart = JSON.parse(await redis.get(key)) ?? []; //#get
await redis.set(key, JSON.stringify([...cart, item])); //#set`;
