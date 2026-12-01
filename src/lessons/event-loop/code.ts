// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const order = `console.log("A");                     //#a

setTimeout(() => {                     //#timeout
  console.log("D");                    //#d
}, 0);                                 //#timeout

Promise.resolve().then(() => {         //#then
  console.log("C");                    //#c
});                                    //#then

console.log("B");                      //#b`;

// The snippets for "Guess the order". Each one also runs for real in main.ts.
export const guessBasics = `console.log("A");                              //#a
setTimeout(() => console.log("B"), 0);         //#b
Promise.resolve().then(() => console.log("C")); //#c
console.log("D");                              //#d`;

export const guessAwait = `async function run() {
  console.log("A");                    //#a
  await Promise.resolve();
  console.log("B");                    //#b
}

console.log("C");                      //#c
run();
console.log("D");                      //#d`;

export const guessNested = `setTimeout(() => console.log("A"), 0); //#a

Promise.resolve().then(() => {
  console.log("B");                    //#b
  setTimeout(() => console.log("C"), 0); //#c
  queueMicrotask(() => console.log("D")); //#d
});

console.log("E");                      //#e`;

export const guessTimers = `setTimeout(() => console.log("A"), 10); //#a
setTimeout(() => console.log("B"), 0);  //#b
queueMicrotask(() => console.log("C")); //#c
console.log("D");                       //#d`;

export const block = `button.onclick = () => clicks++;        //#click

// one long loop: nothing else runs until it ends
function work(ms) {                     //#sync
  const end = performance.now() + ms;   //#sync
  while (performance.now() < end) {}    //#sync
}

// in chunks: give the event loop a turn every 40 ms
async function workInChunks(ms) {       //#chunks
  const end = performance.now() + ms;   //#chunks
  while (performance.now() < end) {     //#chunks
    work(40);                           //#chunks
    await new Promise((r) => setTimeout(r)); //#yield
  }
}`;
