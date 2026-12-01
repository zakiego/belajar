// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { HttpsCopy } from "./copy";

export const samples = (c: HttpsCopy["code"]) => {
const client = `// ${c.httpPlain}
await fetch("http://shop.test/login", {     //#http
  method: "POST",                             //#http
  body: JSON.stringify({ password }),         //#http
});

// ${c.httpsSame}
await fetch("https://shop.test/login", {    //#https
  method: "POST",                             //#https
  body: JSON.stringify({ password }),         //#https
});`;

const server = `import https from "node:https";

// ${c.tlsDecrypts}
https.createServer({ key, cert }, app).listen(443); //#decrypt

app.post("/login", (req, res) => {            //#decrypt
  const { password } = req.body;              //#decrypt
});`;

const handshake = `// ${c.browser}
const mine = await generateKey("ECDH P-256");   //#hello
send({ hello: "TLS 1.3", keyShare: mine.public }); //#hello

// ${c.server}
const its = await generateKey("ECDH P-256");    //#serverhello
send({ keyShare: its.public, cert });           //#serverhello

// ${c.browser}
checkCert(cert, "shop.test");                   //#cert

// ${c.bothSides}
const secret = ecdh(mine.private, its.public);  //#secret
const key = hkdf(secret, "tls13 key");          //#finish`;

const encrypt = `// ${c.freshNonce}
const iv = crypto.getRandomValues(new Uint8Array(12)); //#iv
const sealed = await crypto.subtle.encrypt(          //#seal
  { name: "AES-GCM", iv }, sessionKey, message,       //#seal
);
send(iv, sealed);                                     //#seal

// ${c.serverSameKey}
const text = await crypto.subtle.decrypt(            //#open
  { name: "AES-GCM", iv }, sessionKey, sealed,        //#open
);
// ${c.oneByte}             //#fail`;

const certCheck = `function checkCert(cert, host) {
  const ca = trustStore[cert.issuer];                 //#sig
  if (!ca || !verify(ca.publicKey, cert)) {            //#sig
    return "not private: unknown signer";             //#sigbad
  }
  if (cert.subject !== host) {                        //#name
    return "not private: wrong name";                 //#namebad
  }
  if (Date.now() > cert.notAfter) {                   //#date
    return "not private: expired";                    //#datebad
  }
  return "secure";                                    //#ok
}`;

  return { client, server, handshake, encrypt, certCheck };
};
