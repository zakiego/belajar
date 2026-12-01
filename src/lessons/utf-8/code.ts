// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { Utf8Copy } from "./copy";

export const samples = (c: Utf8Copy["code"]) => {

const encode = `function encodePoint(cp) {
  // ${c.ascii}
  if (cp <= 0x7f) return [cp];                         //#b1
  // ${c.two}
  if (cp <= 0x7ff) return [0xc0 | (cp >> 6),           //#b2
                           0x80 | (cp & 0x3f)];        //#b2
  // ${c.three}
  if (cp <= 0xffff) return [0xe0 | (cp >> 12),         //#b3
                            0x80 | ((cp >> 6) & 0x3f), //#b3
                            0x80 | (cp & 0x3f)];       //#b3
  // ${c.four}
  return [0xf0 | (cp >> 18),                           //#b4
          0x80 | ((cp >> 12) & 0x3f),                  //#b4
          0x80 | ((cp >> 6) & 0x3f),                   //#b4
          0x80 | (cp & 0x3f)];                         //#b4
}`;

const decode = `function charLength(lead) {
  if (lead >> 7 === 0b0) return 1;      //#read
  if (lead >> 5 === 0b110) return 2;    //#read
  if (lead >> 4 === 0b1110) return 3;   //#read
  if (lead >> 3 === 0b11110) return 4;  //#read
  throw new Error("continuation byte"); //#cont
}`;

const lengths = `const s = "👋🏽";
// ${c.units}
s.length;                                      //#units
// ${c.points}
[...s].length;                                 //#points
// ${c.graphemes}
[...new Intl.Segmenter().segment(s)].length;   //#graphemes
// ${c.bytes}
new TextEncoder().encode(s).length;            //#bytes`;

const truncate = `function truncateBytes(text, max) {
  const bytes = new TextEncoder().encode(text);
  let n = Math.min(max, bytes.length);                 //#cut
  // ${c.backUp}
  while (n > 0 && (bytes[n] & 0xc0) === 0x80) n--;     //#safe
  return new TextDecoder().decode(bytes.slice(0, n));  //#cut
}`;

  return { encode, decode, lengths, truncate };
};
