// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { MessageQueuesCopy } from "./copy";

export const samples = (c: MessageQueuesCopy["code"]) => {

const checkout = `app.post("/orders", async (req, res) => {
  const order = await db.orders.insert(req.body);        //#publish
  await queue.send("receipts", { orderId: order.id });   //#publish
  res.status(201).json(order); // ${c.noWait}  //#publish
});`;

const consume = `const msg = await queue.receive("receipts");   //#receive,redeliver
// ${c.hiddenNow}
await sendReceiptEmail(msg.body.orderId);      //#crash,redeliver
await queue.ack(msg);                          //#ack`;

const worker = `for (;;) {
  const msg = await queue.receive("receipts", {     //#receive,threw,dead
    visibilityTimeout: 30,                          //#receive,wait
  });
  if (!msg) continue;                               //#empty
  try {
    const order = JSON.parse(msg.body);             //#receive,threw,crash
    await sendReceiptEmail(order);                  //#receive,crash
    await queue.ack(msg);                           //#ack
  } catch (err) {
    log.error(err); // ${c.noAckBack}   //#threw
  }
}`;

const config = `createQueue("receipts", {
  visibilityTimeout: 30,                  //#wait,receive
  redrivePolicy: {                        //#dead
    deadLetterTarget: "receipts-dlq",     //#dead
    maxReceiveCount: 3,                   //#dead,threw
  },
});`;

const scale = `// ${c.onePerWorker}
for (let i = 0; i < WORKERS; i++) {                       //#workers
  startWorker("receipts");                                //#workers
}

// ${c.watchAge}
setInterval(async () => {
  const { depth, oldestAgeSec } = await queue.stats("receipts"); //#spike,behind
  if (oldestAgeSec > 10) addWorker();                     //#behind
}, 5000);`;

  return { checkout, consume, worker, config, scale };
};
