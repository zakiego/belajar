// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { IdempotencyCopy } from "./copy";

export const samples = (c: IdempotencyCopy["code"]) => {

const client = `const key = crypto.randomUUID();                 //#key
// ${c.sameKey}
await withRetry(() => fetch("/payments", {      //#send,retry
  method: "POST",
  headers: { "Idempotency-Key": key },          //#send,retry
  body: JSON.stringify({ amount: 2000 }),       //#send,retry
}));`;

const server = `app.post("/payments", async (req, res) => {
  const key = req.get("Idempotency-Key");                 //#lookup,hit
  const seen = await keys.get(key);                       //#lookup,hit
  if (seen) {                                             //#hit
    res.set("Idempotent-Replayed", "true");               //#hit
    return res.status(seen.status).json(seen.body);       //#hit
  }
  await keys.insert(key, { state: "processing" });        //#lock
  const charge = await card.charge(req.body.amount);      //#lock
  await keys.done(key, { status: 201, body: charge });    //#lock
  res.status(201).json(charge);                           //#reply
});`;

const handle = `async function handle(key, body) {
  if (!key) return charge(body);                        //#nokey
  const rec = await keys.get(key);                      //#new,replay,conflict,mismatch
  if (rec && rec.hash !== hash(body))                   //#mismatch
    return { status: 422 }; // ${c.reused}        //#mismatch
  if (rec?.state === "processing")                      //#conflict
    return { status: 409 }; // ${c.stillRunning}    //#conflict
  if (rec) return { ...rec.response, replayed: true };  //#replay
  // ${c.atomic}
  await keys.insert(key, { hash: hash(body), state: "processing" }); //#new,conflict
  const response = await charge(body);                  //#new
  await keys.update(key, { state: "done", response });  //#new
  return response;                                      //#new
}`;

const methods = `// ${c.setsValue}
PUT /cart/items/42        { "qty": 2 }         //#put

// ${c.addsValue}
POST /cart/items/42/add   { "qty": 1 }         //#post

// ${c.removes}
DELETE /cart/items/42                          //#delete

// ${c.withKey}
POST /cart/items/42/add   { "qty": 1 }         //#keyed
Idempotency-Key: 5f0c2a9e-…                    //#keyed`;

  return { client, server, handle, methods };
};
