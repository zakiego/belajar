// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { PromisesCopy } from "./copy";

export const samples = (c: PromisesCopy["code"]) => {

const then = `const p = fetch("/api/user");          //#call
console.log(p); // Promise {<pending>}   //#call

p.then((res) => res.json())             //#then,ok
  .then((user) => show(user))           //#then,ok
  .catch((err) => showError(err));      //#then,fail`;

const awaitCode = `// ${c.sameThing}
async function load() {                       //#await
  try {
    const res = await fetch("/api/user");     //#await
    const user = await res.json();            //#await
    show(user);                               //#await
  } catch (err) {                             //#awaitfail
    showError(err);                           //#awaitfail
  }
}`;

const chain = `const start = Promise.resolve(1);      //#res
// ${c.orReject} Promise.reject(new Error("start"))  //#rej

start
  .then((x) => {                         //#a
    if (failA) throw new Error("A");     //#athrow
    return x + 1;                        //#aret
  })
  .catch((err) => 0) // ${c.recovers}  //#catch
  .then((x) => {                         //#b
    if (failB) throw new Error("B");     //#bthrow
    return x * 10;                       //#bret
  })
  .finally(() => cleanUp()); // ${c.always} //#finally`;

const combine = `const reqs = [get("A"), get("B"), get("C")];

await Promise.all(reqs);        // ${c.all}     //#all
await Promise.race(reqs);       // ${c.race}    //#race
await Promise.allSettled(reqs); // ${c.settled} //#allSettled
await Promise.any(reqs);        // ${c.any}     //#any`;

  return { then, await: awaitCode, chain, combine };
};
