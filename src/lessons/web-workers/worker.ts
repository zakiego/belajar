// Runs on its own thread. There is no document or window in here, only messages in and out.
import { countPrimes, type FromWorker, type ToWorker } from "./primes";

// The project type-checks against the DOM lib, so describe the worker scope we use by hand.
const scope = self as unknown as {
  addEventListener(type: "message", fn: (e: MessageEvent<ToWorker>) => void): void;
  postMessage(msg: FromWorker, transfer?: Transferable[]): void;
};

scope.addEventListener("message", (e) => {
  const msg = e.data;
  if (msg.kind === "primes") {
    const t0 = performance.now();
    const count = countPrimes(msg.n);
    scope.postMessage({ id: msg.id, kind: "primes", count, ms: performance.now() - t0 });
  } else {
    // Send the buffer straight back, the same way it came in
    scope.postMessage({ id: msg.id, kind: "echo", buf: msg.buf }, msg.transfer ? [msg.buf] : []);
  }
});
