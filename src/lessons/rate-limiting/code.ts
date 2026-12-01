// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const client = `const res = await fetch("https://api.shop.test/orders", { //#send
  headers: { "X-API-Key": apiKey },                    //#send
});
res.headers.get("X-RateLimit-Remaining"); // "2"       //#headers

if (res.status === 429) {                              //#reject
  const wait = Number(res.headers.get("Retry-After")); //#reject
  await sleep(wait * 1000);                            //#reject
}`;

export const limiter = `app.use((req, res, next) => {
  const id = req.get("X-API-Key") ?? req.ip;     //#key
  const bucket = limiter.bucket(id, { limit: 3 }); //#key
  if (!bucket.take()) {                          //#take,reject
    res.set("Retry-After", bucket.retryAfter()); //#reject
    return res.status(429).end();                //#reject
  }
  res.set("X-RateLimit-Limit", bucket.limit);    //#headers
  res.set("X-RateLimit-Remaining", bucket.tokens); //#headers
  next();                                        //#take
});`;

export const bucket = `function take(bucket, now) {
  const seconds = (now - bucket.last) / 1000;              //#refill
  bucket.tokens = Math.min(bucket.capacity,                //#refill
    bucket.tokens + seconds * bucket.perSecond);           //#refill
  bucket.last = now;                                       //#refill

  if (bucket.tokens >= 1) {                                //#take
    bucket.tokens -= 1;                                    //#take
    return { status: 200 };                                //#take
  }
  const wait = (1 - bucket.tokens) / bucket.perSecond;     //#reject
  return { status: 429, retryAfter: Math.ceil(wait) };     //#reject
}`;

export const windows = `// fixed: one counter per clock minute
function fixedWindow(id, now) {
  const minute = Math.floor(now / 60);              //#fixed
  const count = counters.incr(\`\${id}:\${minute}\`);  //#fixed
  return count <= 5;                                //#fixed
}

// sliding: count only the last 60 seconds
function slidingWindow(id, now) {
  const recent = log.get(id).filter((t) => t > now - 60); //#slide
  if (recent.length >= 5) return false;            //#slideno
  log.set(id, [...recent, now]);                   //#slideok
  return true;                                     //#slideok
}`;
