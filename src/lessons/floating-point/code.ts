// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { FloatCopy } from "./copy";

export const samples = (c: FloatCopy["code"]) => {

const bits = `// ${c.readBits}
const view = new DataView(new ArrayBuffer(8));
view.setFloat64(0, x);                              //#bits
const raw = view.getBigUint64(0);                   //#bits

const sign = raw >> 63n;                            //#sign
const exponent = Number((raw >> 52n) & 0x7ffn);     //#exp
const mantissa = raw & 0xfffffffffffffn;            //#mant

// ${c.value}
const value = (-1) ** Number(sign)                  //#value
  * (1 + Number(mantissa) / 2 ** 52)                //#value
  * 2 ** (exponent - 1023);                         //#value`;

const compare = `const a = 0.1 + 0.2;                    //#add
// ${c.print}
console.log(a); // 0.30000000000000004  //#add

// ${c.equal}
a === 0.3; // false                     //#equal

// ${c.epsilon}
Math.abs(a - 0.3) < Number.EPSILON;     //#epsilon

// ${c.cents}
const total = 10 + 20; // 30 cents      //#epsilon`;

const gaps = `// ${c.gap}
Number.EPSILON;            // 2 ** -52, the gap after 1  //#fine
2 ** 52 + 0.5;             // 4503599627370496           //#one

// ${c.safe}
Number.MAX_SAFE_INTEGER;   // 2 ** 53 - 1               //#lost
2 ** 53 + 1 === 2 ** 53;   // true                       //#lost`;

  return { bits, compare, gaps };
};
