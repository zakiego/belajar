// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { GarbageCollectionCopy } from "./copy";

export const samples = (c: GarbageCollectionCopy["code"]) => {

const walk = `let user = { name: "Ana" };              //#alloc
user.profile = { avatar: "ana.png" };    //#alloc
let cart = { items: [] };                //#alloc

function link() {                        //#frame
  const a = {};                          //#frame
  const b = { prev: a };                 //#frame
  a.next = b;                            //#frame
}
link(); // ${c.cycleLeft}  //#ret

user = null;                             //#cut`;

const collect = `// ${c.roots}
function collect(roots, heap) {
  const marked = new Set(roots);         //#mark
  const queue = [...roots];              //#mark
  while (queue.length) {                 //#mark
    const obj = queue.shift();           //#mark
    for (const ref of refsOf(obj)) {     //#mark
      if (marked.has(ref)) continue;     //#mark
      marked.add(ref);                   //#mark
      queue.push(ref);                   //#mark
    }
  }
  for (const obj of heap) {              //#sweep
    if (!marked.has(obj)) free(obj);     //#sweep
  }
}`;

const setup = `(function setup() {
  const app = {}, store = {}, user = {}, feed = {}, image = {};
  window.app = app;               //#app
  app.store = store;              //#store
  store.feed = feed;              //#feed
  store.user = user;              //#user
  feed.cover = image;             //#cover
  image.owner = feed;             //#owner
  user.lastFeed = feed;           //#last
})(); // ${c.setupGone}

function compose() {
  let draft = {};                 //#draft
  draft.author = app.store.user;  //#author
  // ${c.stillRunning}
}`;

const cuts = `// ${c.oneLine}
window.app = null;      //#app
app.store = null;       //#store
store.feed = null;      //#feed
store.user = null;      //#user
feed.cover = null;      //#cover
image.owner = null;     //#owner
user.lastFeed = null;   //#last
draft = null;           //#draft
draft.author = null;    //#author`;

const leak = `const cache = [];

function openPanel() {
  const el = document.createElement("div");
  const panel = { el, data: new Float64Array(262144) }; // 2 MB
  const onScroll = () => draw(panel, scrollY);
  window.addEventListener("scroll", onScroll);         //#leak
  document.body.append(el);
  cache.push(panel); // ${c.cacheOnly}  //#cache

  return function close() {
    el.remove();                                        //#close
    // ${c.skipped}
    window.removeEventListener("scroll", onScroll);     //#remove
  };
}`;

  return { walk, collect, setup, cuts, leak };
};
