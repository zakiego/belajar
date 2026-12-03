// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { HarvestCopy } from "./copy";

export const samples = (c: HarvestCopy["code"]) => {

const you = `// ${c.today}
const mine = await crypto.subtle.generateKey(          //#send
  { name: "X25519" }, false, ["deriveBits"]);          //#send
const secret = await crypto.subtle.deriveBits(         //#send
  { name: "X25519", public: serverKey },               //#send
  mine.privateKey, 256);                               //#send
const key = await hkdf(secret);                        //#send
socket.send(mine.publicKey, await encrypt(key, message));  //#send`;

const tap = `const archive = [];
// ${c.noKey}
wire.on("packet", (bytes) => archive.push(bytes));     //#store

// ${c.later}
const [yourKey, serverKey, ciphertext] = archive;      //#break,open
const privateKey = breakX25519(yourKey);               //#break
const secret = x25519(privateKey, serverKey);          //#open
const key = await hkdf(secret);                        //#open
read(await decrypt(key, ciphertext));                  //#open`;

const rule = `// ${c.mosca}
// ${c.lastSent}
const lastSent = migrationYears;                       //#sent
const expires = lastSent + secretYears;                //#expires
if (expires > breakYears) {                            //#exposed
  warn("exposed for " + (expires - breakYears) + " years");  //#exposed
} else {
  relax();  // ${c.safe}  //#safe
}`;

  return { you, tap, rule };
};
