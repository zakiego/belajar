// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { SemverCopy } from "./copy";

export const samples = (c: SemverCopy["code"]) => {

const lib = `// tiny-date/index.js
export function parse(text) {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)); // ${c.patchFix}  //#patch
}

export function addDays(date, n) { // ${c.minorNew}  //#minor
  return new Date(date.getTime() + n * 86400000);     //#minor
}

export function formatDate(date) { // ${c.majorRename}  //#major
  return date.toISOString().slice(0, 10);
}`;

const resolve = `satisfies("1.4.3", "^1.4.2"); // true   //#caret
satisfies("1.5.0", "^1.4.2"); // true   //#caret
satisfies("2.0.0", "^1.4.2"); // false  //#caret
satisfies("1.4.3", "~1.4.2"); // true   //#tilde
satisfies("1.5.0", "~1.4.2"); // false  //#tilde

// ${c.highest}
const picked = published.filter((v) => satisfies(v, range)).at(-1); //#pick`;

const range = `// ${c.caret}
function caret(v) {
  if (v.major > 0) return [\`>=\${v}\`, \`<\${v.major + 1}.0.0\`];  //#caret
  if (v.minor > 0) return [\`>=\${v}\`, \`<0.\${v.minor + 1}.0\`];  //#caret0
  return [\`>=\${v}\`, \`<0.0.\${v.patch + 1}\`];                   //#caret00
}

// ${c.tilde}
function tilde(v) {
  return [\`>=\${v}\`, \`<\${v.major}.\${v.minor + 1}.0\`];          //#tilde
}

function satisfies(version, sets) {
  return sets.some((set) =>                 // ${c.oneOf}  //#or
    set.every((cmp) => cmp.test(version)) && // ${c.allOf}  //#and
    (!version.prerelease || namesItsTuple(set, version))); // ${c.preRule}  //#pre
}`;

  return { lib, resolve, range };
};
