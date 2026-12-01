// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const client = `// http:// sends the request as plain text
await fetch("http://shop.test/login", {     //#http
  method: "POST",                             //#http
  body: JSON.stringify({ password }),         //#http
});

// https:// is the same call. TLS encrypts it first
await fetch("https://shop.test/login", {    //#https
  method: "POST",                             //#https
  body: JSON.stringify({ password }),         //#https
});`;

export const server = `import https from "node:https";

// TLS decrypts each request before your code sees it
https.createServer({ key, cert }, app).listen(443); //#decrypt

app.post("/login", (req, res) => {            //#decrypt
  const { password } = req.body;              //#decrypt
});`;

export const handshake = `// browser
const mine = await generateKey("ECDH P-256");   //#hello
send({ hello: "TLS 1.3", keyShare: mine.public }); //#hello

// server
const its = await generateKey("ECDH P-256");    //#serverhello
send({ keyShare: its.public, cert });           //#serverhello

// browser
checkCert(cert, "shop.test");                   //#cert

// both sides, each with its own private key
const secret = ecdh(mine.private, its.public);  //#secret
const key = hkdf(secret, "tls13 key");          //#finish`;

export const encrypt = `// a fresh nonce for every record
const iv = crypto.getRandomValues(new Uint8Array(12)); //#iv
const sealed = await crypto.subtle.encrypt(          //#seal
  { name: "AES-GCM", iv }, sessionKey, message,       //#seal
);
send(iv, sealed);                                     //#seal

// the server, with the same session key
const text = await crypto.subtle.decrypt(            //#open
  { name: "AES-GCM", iv }, sessionKey, sealed,        //#open
);
// one changed byte and decrypt() throws             //#fail`;

export const certCheck = `function checkCert(cert, host) {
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
