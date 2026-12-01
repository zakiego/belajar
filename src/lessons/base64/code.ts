// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { Base64Copy } from "./copy";

export const samples = (c: Base64Copy["code"]) => {

const encode = `const ABC = "ABC…XYZabc…xyz0123456789+/";      //#lookup

function base64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    // ${c.group}
    const n = bytes[i] << 16                         //#bytes
      | (bytes[i + 1] ?? 0) << 8                     //#bytes
      | (bytes[i + 2] ?? 0);                         //#bytes
    // ${c.split}
    const six = [n >> 18, n >> 12, n >> 6, n]        //#split
      .map((v) => ABC[v & 63]);                      //#lookup
    // ${c.pad}
    const left = bytes.length - i;                   //#pad
    if (left === 1) six[2] = six[3] = "=";           //#pad
    if (left === 2) six[3] = "=";                    //#pad
    out += six.join("");                             //#lookup,pad
  }
  return out;
}`;

const url = `// ${c.urlSafe}
const b64url = base64(bytes)
  .replace(/\\+/g, "-")      //#url
  .replace(/\\//g, "_")      //#url
  .replace(/=+$/, "");      //#url

// ${c.builtIn}
btoa(binaryString);                          //#std
Buffer.from(bytes).toString("base64url");    //#url`;

const query = `const link = \`/reset?token=\${token}\`;        //#link
// ${c.query}
const got = new URL(link, base)                 //#read
  .searchParams.get("token");                   //#read
const bytes = decode(got);                      //#decode`;

  return { encode, url, query };
};
