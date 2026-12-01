// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { BinarySearchCopy } from "./copy";

export const samples = (c: BinarySearchCopy["code"]) => {

const binary = `function binarySearch(arr, target) {
  let lo = 0;                                   //#init
  let hi = arr.length - 1;                      //#init
  while (lo <= hi) {                            //#loop
    // ${c.neverOverflows}
    const mid = Math.floor((lo + hi) / 2);      //#loop
    if (arr[mid] === target) return mid;        //#found
    if (arr[mid] < target) lo = mid + 1;        //#right
    else hi = mid - 1;                          //#left
  }
  return -1; // ${c.gone}       //#missing
}`;

const linear = `function linearSearch(arr, target) {
  // ${c.oneByOne}
  for (let i = 0; i < arr.length; i++) {        //#linear
    if (arr[i] === target) return i;            //#linear
  }
  return -1;                                    //#lmiss
}`;

const assumes = `while (lo <= hi) {
  const mid = Math.floor((lo + hi) / 2);        //#probe
  if (arr[mid] === target) return mid;          //#found
  // ${c.assumes}
  if (arr[mid] < target) lo = mid + 1;          //#probe
  else hi = mid - 1;                            //#probe
}
return -1;                                      //#missing`;

  return { binary, linear, assumes };
};
