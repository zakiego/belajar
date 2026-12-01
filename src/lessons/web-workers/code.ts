// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { WebWorkersCopy } from "./copy";

export const samples = (c: WebWorkersCopy["code"]) => {

const page = `// ${c.blocksPage}
const count = countPrimes(5_000_000);         //#main
render(count);                                //#main

// ${c.secondThread}
const worker = new Worker("primes.js");       //#create
worker.postMessage(5_000_000); // ${c.copied}  //#post
worker.onmessage = (e) => {                   //#onmessage
  render(e.data); // ${c.backOnMain}           //#onmessage
};

// ${c.moveNotCopy}
const buf = new ArrayBuffer(64 * 1024 * 1024); //#transfer
worker.postMessage(buf, [buf]);               //#transfer
buf.byteLength; // 0                          //#transfer`;

const worker = `// primes.js: ${c.noDom}
self.onmessage = (e) => {                     //#post,work
  const count = countPrimes(e.data);          //#work
  self.postMessage(count);                    //#reply
};`;

const run = `// ${c.onMain}
button.onclick = () => {
  out.textContent = countPrimes(n);           //#main
};

// ${c.inWorker}
const worker = new Worker(                    //#worker
  new URL("./worker.js", import.meta.url),    //#worker
  { type: "module" },                         //#worker
);
button.onclick = () => worker.postMessage(n); //#worker
worker.onmessage = (e) => {                   //#reply
  out.textContent = e.data;                   //#reply
};`;

const primes = `// ${c.slowOnPurpose}
function countPrimes(n) {                     //#count
  let count = n > 2 ? 1 : 0;                  //#count
  for (let i = 3; i < n; i += 2) {            //#count
    let prime = true;                         //#count
    for (let d = 3; d * d <= i; d += 2) {     //#count
      if (i % d === 0) { prime = false; break; } //#count
    }
    if (prime) count++;                       //#count
  }
  return count;                               //#count
}`;

const transfer = `const buf = new ArrayBuffer(mb * 1024 * 1024);

// ${c.cloneLine}
worker.postMessage({ buf, move: false });       //#copy
buf.byteLength; // ${c.stillThere}               //#copy

// ${c.transferLine}
worker.postMessage({ buf, move: true }, [buf]); //#transfer
buf.byteLength; // 0, ${c.detached}              //#transfer`;

const echo = `// worker.js: ${c.sameWay}
self.onmessage = (e) => {
  const { buf, move } = e.data;                 //#copy,transfer
  self.postMessage(buf, move ? [buf] : []);     //#copy,transfer
};`;

  return { page, worker, run, primes, transfer, echo };
};
