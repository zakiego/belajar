// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const poll = `// polling: ask on a timer, mostly for nothing
setInterval(async () => {                          //#poll
  const res = await fetch(\`\${API}/payments?since=\${last}\`); //#poll
  const payments = await res.json();               //#found
  payments.forEach(markPaid);                      //#found
}, 30_000);                                        //#poll`;

export const hook = `// webhooks: register your URL once
const { secret } = await provider.webhookEndpoints.create({ //#register
  url: "https://shop.test/webhooks",               //#register
  events: ["payment.succeeded"],                   //#register
});

// then the provider calls you
app.post("/webhooks", async (req, res) => {        //#receive
  const event = verify(req, secret);               //#receive
  await queue.add(event);                          //#ack
  res.sendStatus(200);                             //#ack
});`;

export const sign = `// provider: sign the exact bytes it sends
const t = Math.floor(Date.now() / 1000);           //#sign
const v1 = hmacSha256(SECRET, \`\${t}.\${body}\`);     //#sign
headers["Webhook-Signature"] = \`t=\${t},v1=\${v1}\`; //#sign`;

export const verify = `// your server: use the raw body, not parsed JSON
const { t, v1 } = parseHeader(req.get("Webhook-Signature")); //#parse
const expected = hmacSha256(MY_SECRET, \`\${t}.\${rawBody}\`); //#hmac
if (!timingSafeEqual(v1, expected)) {              //#compare
  return res.status(400).send("bad signature");    //#bad
}
const event = JSON.parse(rawBody);                 //#ok`;

export const retry = `// provider: retry until it gets a 2xx
for (const delay of [0, 60, 300, 1800]) {          //#retry
  await sleep(delay * 1000);                       //#retry
  const res = await post(url, event, { timeout: 10_000 }); //#deliver
  if (res.ok) break;                               //#done
}`;

export const dedupe = `app.post("/webhooks", async (req, res) => {
  const event = verify(req, secret);
  if (await db.seen(event.id)) {                   //#seen
    return res.sendStatus(200);                    //#skip
  }
  await fulfillOrder(event);                       //#work
  await db.markSeen(event.id);                     //#work
  res.sendStatus(200);                             //#late
});`;

export const replay = `const { t, v1 } = parseHeader(req.get("Webhook-Signature"));
const expected = hmacSha256(SECRET, \`\${t}.\${rawBody}\`); //#sig
if (!timingSafeEqual(v1, expected)) {              //#sig
  return res.status(400).send("bad signature");    //#sigbad
}
const age = Math.floor(Date.now() / 1000) - t;     //#age
if (age > 300) {                                   //#age
  return res.status(400).send("too old");          //#old
}
handle(JSON.parse(rawBody));                       //#ok`;
