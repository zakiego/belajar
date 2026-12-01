// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { SignaturesCopy } from "./copy";

export const samples = (c: SignaturesCopy["code"]) => {

const sign = `// ${c.once}
const keys = await crypto.subtle.generateKey(       //#keys
  { name: "ECDSA", namedCurve: "P-256" },           //#keys
  false, ["sign", "verify"]);                       //#keys
publish(keys.publicKey);                            //#keys

const data = new TextEncoder().encode(message);     //#hash
// ${c.hashesFirst}
const signature = await crypto.subtle.sign(         //#sign
  { name: "ECDSA", hash: "SHA-256" },               //#hash,sign
  keys.privateKey, data);                           //#sign
send({ message, signature });                       //#send`;

const verify = `// ${c.yours}
const ok = await crypto.subtle.verify(              //#verify
  { name: "ECDSA", hash: "SHA-256" },               //#verify
  mayaPublicKey, signature,                         //#verify,key,sig
  new TextEncoder().encode(message));               //#verify,msg
if (!ok) throw new Error("bad signature"); // ${c.reject}  //#bad
install(message);                                   //#ok`;

  return { sign, verify };
};
