// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { PublicKeyCopy } from "./copy";

export const samples = (c: PublicKeyCopy["code"]) => {

const keys = `// ${c.bobOnce}
const p = 61, q = 53;                    //#keys
const n = p * q;               // 3233   //#keys
const phi = (p - 1) * (q - 1); // 3120   //#keys
const e = 17;                            //#keys
const d = modInverse(e, phi);  // 2753   //#keys
publish({ n, e });  // ${c.share}   //#publish
keep({ d });        // ${c.keep}    //#publish`;

const send = `// ${c.anaPublic}
const bytes = new TextEncoder().encode(message);  //#encrypt
const cipher = [...bytes].map(                    //#encrypt
  (m) => modPow(m, e, n));  // m^e mod n          //#encrypt
send(cipher);                                     //#send

// ${c.bobPrivate}
const plain = cipher.map(                         //#decrypt
  (c) => modPow(c, d, n));  // c^d mod n          //#decrypt
new TextDecoder().decode(new Uint8Array(plain));  //#decrypt`;

const rsa = `const n = p * q;                          //#keys
const phi = (p - 1) * (q - 1);            //#keys
const e = 17; // ${c.coprime}  //#keys
const d = modInverse(e, phi);             //#keys

const c = modPow(m, e, n);    // ${c.anyone}  //#encrypt
const back = modPow(c, d, n); // ${c.onlyBob}  //#decrypt
const nope = modPow(c, e, n); // ${c.noGood}  //#wrong`;

const crack = `// ${c.eve}
for (let f = 2; f * f <= n; f++) {        //#crack
  if (n % f === 0) return [f, n / f];     //#crack
}`;

const real = `const keys = await crypto.subtle.generateKey({     //#keygen
  name: "RSA-OAEP", modulusLength: 2048,             //#keygen
  publicExponent: new Uint8Array([1, 0, 1]), // 65537 //#keygen
  hash: "SHA-256",                                   //#keygen
}, false, ["encrypt", "decrypt"]);                   //#keygen

// ${c.random}
const cipher = await crypto.subtle.encrypt(          //#encrypt
  { name: "RSA-OAEP" }, keys.publicKey, bytes);      //#encrypt

const plain = await crypto.subtle.decrypt(           //#decrypt
  { name: "RSA-OAEP" }, keys.privateKey, cipher);    //#decrypt`;

  return { keys, send, rsa, crack, real };
};
