// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { DebounceCopy } from "./copy";

export const samples = (c: DebounceCopy["code"]) => {

const search = `const input = document.querySelector("#search");

// ${c.everyKey}
input.addEventListener("input", (e) => {         //#raw
  search(e.target.value);                        //#raw
});                                              //#raw

// ${c.afterPause}
const searchLater = debounce(search, 300);       //#debounce
input.addEventListener("input", (e) => {         //#debounce
  searchLater(e.target.value);                   //#debounce
});                                              //#debounce

// ${c.steadyBeat}
const searchSteady = throttle(search, 300);      //#throttle
input.addEventListener("input", (e) => {         //#throttle
  searchSteady(e.target.value);                  //#throttle
});                                              //#throttle`;

const debounce = `function debounce(fn, wait) {
  let timer;
  return (...args) => {
    clearTimeout(timer); // ${c.cancelLast}  //#reset
    timer = setTimeout(() => {               //#reset
      fn(...args); // ${c.quietFor}          //#fire
    }, wait);                                //#reset
  };
}`;

const throttle = `function throttle(fn, wait) {
  let last = -Infinity;
  let timer = null;
  let pending;
  return (...args) => {
    const left = wait - (Date.now() - last);
    if (left <= 0 && !timer) {                  //#lead
      last = Date.now();                        //#lead
      fn(...args); // ${c.windowOpen}           //#lead
      return;                                   //#lead
    }
    pending = args; // ${c.keepNewest}          //#wait
    timer ??= setTimeout(() => {                //#wait
      timer = null;                             //#trail
      last = Date.now();                        //#trail
      fn(...pending); // ${c.windowEnds}        //#trail
    }, left);                                   //#wait
  };
}`;

const scroll = (leadOnly: boolean) => `const feed = document.querySelector(".feed");
const update = () => setProgress(feed.scrollTop);  //#throttle

// ${leadOnly ? c.dropsInside : c.duringScroll}
const onScroll = ${leadOnly ? "throttle(update, 100, { trailing: false });" : "throttle(update, 100);"} //#throttle

// ${c.afterScroll}
const onScrollEnd = debounce(() => {               //#ended
  savePosition(feed.scrollTop);                    //#ended
}, 200);                                           //#ended

feed.addEventListener("scroll", () => {
  onScroll();                                      //#throttle
  onScrollEnd();                                   //#ended
}, { passive: true });`;

  return { search, debounce, throttle, scrollBoth: scroll(false), scrollLead: scroll(true) };
};
