// A small LZ77, the first half of gzip (DEFLATE). The second half, Huffman coding, is left out.

export const MIN_MATCH = 3;
export const MAX_MATCH = 258;
export const WINDOW = 32768;

// A literal is { at, len: 1, dist: 0 }. A back-reference copies `len` symbols from `dist` back.
export type Token = { at: number; len: number; dist: number };

// Greedy LZ77 over any list of symbols (letters or bytes). Like gzip, it only checks
// earlier spots that start with the same three symbols, found through a hash of them.
export function lz77(sym: ArrayLike<string | number>, maxTries = 128): Token[] {
  const n = sym.length;
  const out: Token[] = [];
  const heads = new Map<string, number[]>();
  const key = (i: number) => `${sym[i]}\u0000${sym[i + 1]}\u0000${sym[i + 2]}`;
  const add = (i: number) => {
    if (i + 2 >= n) return;
    const k = key(i);
    const list = heads.get(k);
    if (list) list.push(i);
    else heads.set(k, [i]);
  };

  let i = 0;
  while (i < n) {
    let dist = 0;
    let len = 0;
    const list = i + 2 < n ? heads.get(key(i)) : undefined;
    if (list) {
      for (let c = list.length - 1, tries = 0; c >= 0 && tries < maxTries; c--, tries++) {
        const j = list[c];
        if (i - j > WINDOW) break;
        let l = 0;
        while (l < MAX_MATCH && i + l < n && sym[j + l] === sym[i + l]) l++;
        if (l > len) {
          len = l;
          dist = i - j;
          if (l === MAX_MATCH) break;
        }
      }
    }
    if (len >= MIN_MATCH) {
      out.push({ at: i, len, dist });
      for (let k = 0; k < len; k++) add(i + k);
      i += len;
    } else {
      out.push({ at: i, len: 1, dist: 0 });
      add(i);
      i += 1;
    }
  }
  return out;
}

// Rough size of the token stream: a literal costs its own bytes, a back-reference about 2.
export const REF_BYTES = 2;
