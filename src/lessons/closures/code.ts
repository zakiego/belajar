// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ClosuresCopy } from "./copy";

export const samples = (c: ClosuresCopy["code"]) => {

const counter = `function makeCounter() {           //#call
  let count = 0;                    //#call
  return function inc() {           //#inc,return
    count += 1;                     //#body
    return count;                   //#body
  };                                //#inc
}

const c1 = makeCounter();           //#call,c1
c1(); // 1                          //#call1
c1(); // 2                          //#call2
const c2 = makeCounter(); // ${c.ownScope} //#c2`;

const own = `// ${c.inside}
function makeCounter() {            //#make
  let count = 0;                    //#make
  return () => {                    //#make
    count += 1;                     //#inc
    return count;                   //#inc
  };
}`;

const shared = `// ${c.outside}
let count = 0;                      //#make
function makeCounter() {            //#make
  return () => {                    //#make
    count += 1;                     //#inc
    return count;                   //#inc
  };
}`;

const loop = `// ${c.oneI}
for (var i = 0; i < n; i++) {           //#var
  setTimeout(() => console.log(i));     //#var
}

// ${c.freshI}
for (let i = 0; i < n; i++) {           //#let
  setTimeout(() => console.log(i));     //#let
}`;

  return { counter, own, shared, loop };
};
