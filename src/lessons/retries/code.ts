// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { RetriesCopy } from "./copy";

export const samples = (c: RetriesCopy["code"]) => {

const retry = `async function callWithRetry(url, maxAttempts = 4) {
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

const backoff = `function delayFor(attempt, { base, jitter }) {
  const cap = base * 2 ** (attempt - 1);             //#exp
  if (!jitter) return cap; // ${c.sameWait} //#nojitter
  return Math.random() * cap; // full jitter          //#jitter
}

for (let attempt = 1; attempt <= maxAttempts; attempt++) { //#max
  const res = await call();
  if (res.ok) return res;                            //#ok
  await sleep(delayFor(attempt, opts));              //#exp
}
throw new Error("gave up");                          //#giveup`;

const shouldRetry = `function shouldRetry(err) {
  if (err.name === "TimeoutError") return true;      //#timeout
  const s = err.status;
  if (s === 429) return true; // ${c.retryAfter} //#429
  if (s >= 500) return true;  // ${c.trouble} //#5xx
  return false; // ${c.wrong}   //#4xx
}`;

const payClient = `// ${c.oneKey}
const key = crypto.randomUUID();                     //#key
await callWithRetry("/charges", {                     //#send
  method: "POST",                                     //#send
  headers: { "Idempotency-Key": key },                //#key
  body: JSON.stringify({ amount: 2000 }),             //#send
});`;

const payServer = `app.post("/charges", async (req, res) => {
  const key = req.get("Idempotency-Key");
  const seen = key && (await saved.get(key));         //#check
  if (seen) return res.status(201).json(seen);        //#replay
  const charge = await db.charges.insert(req.body);   //#charge
  if (key) await saved.put(key, charge);              //#store
  res.status(201).json(charge);                       //#charge
});`;

  return { retry, backoff, shouldRetry, payClient, payServer };
};
