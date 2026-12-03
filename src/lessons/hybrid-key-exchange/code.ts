// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { HybridCopy } from "./copy";

export const samples = (c: HybridCopy["code"]) => {

const client = `const ecdh = await x25519.generateKey();            //#keys
const kem = ml_kem768.keygen();                     //#keys
// ${c.share}
send(concat(kem.publicKey, ecdh.publicKey));        //#send

const [ciphertext, serverKey] = split(reply, 1088); //#finish
const pq = ml_kem768.decapsulate(ciphertext, kem.secretKey);  //#finish
const classic = await x25519.derive(ecdh.privateKey, serverKey);  //#finish
// ${c.joined}
const secret = concat(pq, classic);                 //#mix
// ${c.schedule}
const key = await hkdf(secret);                     //#mix`;

const server = `const [kemKey, clientKey] = split(share, 1184);     //#server
const ecdh = await x25519.generateKey();            //#server
const classic = await x25519.derive(ecdh.privateKey, clientKey);  //#server
const kem = ml_kem768.encapsulate(kemKey);          //#server
// ${c.reply}
send(concat(kem.cipherText, ecdh.publicKey));       //#reply
const key = await hkdf(concat(kem.sharedSecret, classic));  //#mix`;

const attacker = `// ${c.recorded}
const { ciphertext } = recording;                   //#rec
const classic = broken.x ? crackX25519(recording) : unknown;  //#x
const pq = broken.pq ? crackMlKem(recording) : unknown;  //#pq
// ${c.needsAll}
const key = await hkdf(concat(pq, classic));        //#key
read(await decrypt(key, ciphertext));               //#read`;

  return { client, server, attacker };
};
