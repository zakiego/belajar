// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const registerClient = `const options = await post("/register/start", { name }); //#options

// the device makes a new key pair for this site
const cred = await navigator.credentials.create({  //#create
  publicKey: {                                       //#create
    challenge: options.challenge,                    //#create
    rp: { id: "shop.test" },                         //#create
    user: { id: options.userId, name },              //#create
    pubKeyCredParams: [{ type: "public-key", alg: -7 }], //#create
  },                                                 //#create
});

await post("/register/finish", cred);             //#send`;

export const registerServer = `app.post("/register/start", (req, res) => {   //#options
  req.session.challenge = randomBytes(32);        //#options
  res.json({ challenge: req.session.challenge, userId }); //#options
});

app.post("/register/finish", async (req, res) => { //#send
  const { id, publicKey } = await verifyRegistration(req.body, req.session.challenge); //#send
  await db.keys.insert({ user, id, publicKey });  //#store
});`;

export const loginClient = `const { challenge } = await post("/login/start"); //#challenge

// you unlock the device, it signs with the private key
const assertion = await navigator.credentials.get({ //#sign
  publicKey: { challenge, rpId: "shop.test" },        //#sign
});

await post("/login/finish", assertion);            //#send`;

export const loginServer = `app.post("/login/start", (req, res) => {        //#challenge
  req.session.challenge = randomBytes(32);         //#challenge
  res.json({ challenge: req.session.challenge });  //#challenge
});

app.post("/login/finish", async (req, res) => {   //#send
  const key = await db.keys.find(req.body.id);     //#verify
  await finishLogin(key, req.body, req.session);   //#verify
  res.json({ user: key.user });                    //#ok
});`;

export const finish = `async function finishLogin(key, assertion, session) {
  const { clientData, signature } = assertion;
  const ok = await crypto.subtle.verify(           //#sig
    { name: "ECDSA", hash: "SHA-256" }, key.publicKey, signature, signedData, //#sig
  );
  if (!ok) throw new Error("bad signature");       //#sigbad
  if (clientData.challenge !== session.challenge) { //#challenge
    throw new Error("old challenge");              //#challengebad
  }
  if (clientData.origin !== "https://shop.test") { //#origin
    throw new Error("wrong site");                 //#originbad
  }
  session.challenge = null; // used once            //#ok
}`;
