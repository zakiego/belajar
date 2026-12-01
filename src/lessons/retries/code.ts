// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const retry = `async function callWithRetry(url, maxAttempts = 4) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetchWithTimeout(url, 2000);  //#call
      if (res.ok) return res;                         //#ok
      throw new HttpError(res.status);                //#fail
    } catch (err) {                                   //#fail
      if (attempt === maxAttempts) throw err;         //#giveup
      const delay = 1000 * 2 ** (attempt - 1);        //#wait
      await sleep(delay); // 1s, 2s, 4s               //#wait
    }
  }
}`;

export const backoff = `function delayFor(attempt, { base, jitter }) {
  const cap = base * 2 ** (attempt - 1);             //#exp
  if (!jitter) return cap; // everyone waits the same //#nojitter
  return Math.random() * cap; // full jitter          //#jitter
}

for (let attempt = 1; attempt <= maxAttempts; attempt++) { //#max
  const res = await call();
  if (res.ok) return res;                            //#ok
  await sleep(delayFor(attempt, opts));              //#exp
}
throw new Error("gave up");                          //#giveup`;

export const shouldRetry = `function shouldRetry(err) {
  if (err.name === "TimeoutError") return true;      //#timeout
  const s = err.status;
  if (s === 429) return true; // wait for Retry-After //#429
  if (s >= 500) return true;  // the server is having trouble //#5xx
  return false; // 4xx: the request itself is wrong   //#4xx
}`;

export const payClient = `// one key per payment, sent again on every retry
const key = crypto.randomUUID();                     //#key
await callWithRetry("/charges", {                     //#send
  method: "POST",                                     //#send
  headers: { "Idempotency-Key": key },                //#key
  body: JSON.stringify({ amount: 2000 }),             //#send
});`;

export const payServer = `app.post("/charges", async (req, res) => {
  const key = req.get("Idempotency-Key");
  const seen = key && (await saved.get(key));         //#check
  if (seen) return res.status(201).json(seen);        //#replay
  const charge = await db.charges.insert(req.body);   //#charge
  if (key) await saved.put(key, charge);              //#store
  res.status(201).json(charge);                       //#charge
});`;
