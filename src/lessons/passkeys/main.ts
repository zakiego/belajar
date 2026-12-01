import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import {
  FAKE_ORIGIN,
  ORIGIN,
  RP,
  account,
  b64url,
  check,
  hex,
  newPasskey,
  randomBytes,
  rawPublic,
  sign,
  type Assertion,
  type Checks,
  type ClientData,
} from "./crypto";

const OPS = {
  keygen: (dur = 1400): PipeNode => ({ op: "new key pair", icon: "key", dur, color: "var(--amber)" }),
  sign: (dur = 1400): PipeNode => ({ op: "unlock + sign", icon: "fingerprint", dur, color: "var(--amber)" }),
  verify: (dur = 1200): PipeNode => ({ op: "verify", icon: "shield", dur, color: "var(--green)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const dots = (n = 12) => "•".repeat(n);
const row = (pass: boolean, text: string, extra = "") => `<div class="check-row ${pass ? "ok" : "bad"}${extra}">${svg(pass ? "check" : "x")}${text}</div>`;

/* ---------- 01 Register ---------- */
{
  const root = byId("flow-register");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { name: "", challenge: "", userId: "", credId: "", keys: null as CryptoKeyPair | null, pub: "" };
  const light = (tag: string | null) => {
    lightCode("reg-client", tag);
    lightCode("reg-server", tag);
  };
  const input = () => panel.querySelector("input");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Pick a username, then make a passkey for shop.test",
      button: "Make a passkey",
      validate() {
        const el = input()!;
        el.setCustomValidity(state.name.trim() ? "" : "Pick a username");
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label("Sign up", ` <b>${ORIGIN}</b>`)}
          <ui-field class="field"><ui-field-label>Username</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.name)}" placeholder="Pick a username" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
          <p class="mono" style="margin:12px 0 0;color:var(--muted)">No password field. That's the point</p>`;
        const el = input()!;
        el.addEventListener("input", () => {
          state.name = el.value;
          el.setCustomValidity("");
        });
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: "Asking the server…",
      caption: "The server answers with a random challenge and an id for you",
      button: "Ask the device",
      async enter(ctx) {
        light("options");
        flow.active("browser");
        const name = state.name.trim();
        panel.innerHTML = `${label("Request", ` <b>POST /register/start</b>`)}<pre class="json">${jsonHtml({ name })}</pre>`;
        await flow.move(ctx, "browser", "server", `name: ${short(name, 10)}`);
        flow.active("server");
        state.challenge = b64url(randomBytes(16));
        state.userId = b64url(randomBytes(8));
        panel.innerHTML = `${label("Response")}<pre class="json">${jsonHtml({ challenge: state.challenge, userId: state.userId, rp: RP })}</pre>`;
        await flow.move(ctx, "server", "browser", "challenge", "token");
        flow.active("browser");
      },
    },
    {
      pending: "Making a key pair…",
      caption: "Your device makes a new key pair, just for shop.test",
      button: "Send the public key",
      async enter(ctx) {
        light("create");
        flow.active("browser");
        await flow.move(ctx, "browser", "device", "create()");
        flow.active("device");
        const keys = (state.keys = await ctx.run(newPasskey()));
        state.pub = hex(await ctx.run(rawPublic(keys.publicKey)));
        state.credId = b64url(randomBytes(16));
        const p = pipe([{ k: "site", v: RP }, OPS.keygen(), { k: "key pair", v: "public + private" }]);
        panel.innerHTML = `${label("ECDSA P-256", `<span style="font-weight:400">made by Web Crypto, in this tab</span>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="pk-ledger reveal">
            <div class="kept"><span class="lab">kept</span><span>private key <span class="mono">${dots()}</span>, never leaves the device</span></div>
            <div><span class="lab">sent</span><span>public key <span class="mono">${short(state.pub, 28)}</span></span></div>
          </div>`,
        );
      },
    },
    {
      pending: "Sending…",
      caption: "Only the public key leaves the device",
      button: "Save it",
      async enter(ctx) {
        light("send");
        flow.active("device");
        panel.innerHTML = `${label("Request", ` <b>POST /register/finish</b>`)}<pre class="json">${jsonHtml({
          id: state.credId,
          publicKey: short(state.pub, 24),
          challenge: state.challenge,
          origin: ORIGIN,
        })}</pre>`;
        await flow.move(ctx, "device", "browser", "public key", "token");
        flow.active("browser");
        await flow.move(ctx, "browser", "server", "public key", "token");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", row(true, "Same challenge it sent, from the right site", " reveal"));
      },
    },
    {
      caption: "The server keeps your public key. Nothing in it can log you in",
      button: "Start over",
      async enter(ctx) {
        light("store");
        flow.active("server");
        panel.innerHTML = `${label("Database row")}<pre class="json">${jsonHtml({ user: state.name.trim(), id: state.credId, publicKey: short(state.pub, 24) })}</pre>`;
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", row(true, "If this table leaks, there's no password to steal", " reveal"));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Sign in ---------- */
{
  const root = byId("flow-signin");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const USER = "ana";
  const state = { challenge: "", assertion: null as Assertion | null };
  const light = (tag: string | string[] | null) => {
    lightCode("login-client", tag);
    lightCode("login-server", tag);
  };

  const steps: Step[] = [
    {
      caption: "shop.test has Ana's public key. Sign in to prove you hold the private one",
      button: "Sign in",
      async enter(ctx) {
        light(null);
        flow.active("server");
        const acc = await ctx.run(account());
        panel.innerHTML = `${label("Database row", `<a href="#register">How it got there ↑</a>`)}<pre class="json">${jsonHtml({
          user: USER,
          id: acc.id,
          publicKey: short(acc.publicHex, 24),
        })}</pre>`;
      },
    },
    {
      pending: "Asking for a challenge…",
      caption: "The server sends a fresh random challenge, good for one sign-in",
      button: "Sign it",
      async enter(ctx) {
        light("challenge");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>POST /login/start</b>`)}`;
        await flow.move(ctx, "browser", "server", "start");
        flow.active("server");
        state.challenge = b64url(randomBytes(16));
        panel.innerHTML = `${label("Challenge")}<p class="pk-challenge reveal">${state.challenge}</p>`;
        await flow.move(ctx, "server", "browser", "challenge", "token");
        flow.active("browser");
      },
    },
    {
      pending: "Signing…",
      caption: "You unlock the device, and it signs the challenge with the private key",
      button: "Send it back",
      async enter(ctx) {
        light("sign");
        flow.active("browser");
        const clientData: ClientData = { type: "webauthn.get", challenge: state.challenge, origin: ORIGIN };
        panel.innerHTML = `${label("What gets signed")}<pre class="json">${jsonHtml(clientData)}</pre>`;
        await flow.move(ctx, "browser", "device", "challenge", "token");
        flow.active("device");
        const acc = await ctx.run(account());
        const a = (state.assertion = await ctx.run(sign(acc.keys.privateKey, clientData)));
        const p = pipe([{ k: "challenge", v: short(state.challenge, 10) }, OPS.sign(), { k: "signature", v: hex(a.signature, 10), cls: "pk-sig" }]);
        panel.insertAdjacentHTML("beforeend", p.html);
        await ctx.wait(p.end);
      },
    },
    {
      pending: "Sending…",
      caption: "Back goes the signature. The private key stays on the device",
      button: "Check it",
      async enter(ctx) {
        light("send");
        flow.active("device");
        const a = state.assertion!;
        panel.innerHTML = `${label("Request", ` <b>POST /login/finish</b>`)}<pre class="json">${jsonHtml({
          ...a.clientData,
          signature: hex(a.signature, 16),
        })}</pre>`;
        await flow.move(ctx, "device", "browser", "signature", "token");
        flow.active("browser");
        await flow.move(ctx, "browser", "server", "signature", "token");
        flow.active("server");
      },
    },
    {
      pending: "Checking…",
      caption: "The stored public key checks out, so you're Ana",
      button: "Start over",
      async enter(ctx) {
        light("verify");
        flow.active("server");
        const acc = await ctx.run(account());
        const a = state.assertion!;
        const c = await ctx.run(check(acc.keys.publicKey, a, state.challenge));
        const p = pipe([{ k: "signature", v: hex(a.signature, 10), cls: "pk-sig" }, OPS.verify(), { k: "public key", v: short(acc.publicHex, 12), cls: "pk-pub" }]);
        panel.innerHTML = `${label("Verify with the stored public key")}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          row(c.sig, "Signature matches Ana's public key", " reveal") +
            row(c.challenge, "It signed the challenge just sent", " reveal") +
            row(c.origin, `Origin is ${ORIGIN}`, " reveal"),
        );
        await ctx.wait(700);
        light(["verify", "ok"]);
        await flow.move(ctx, "server", "browser", `signed in: ${USER}`, "ok");
        flow.active("browser");
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}

/* ---------- 03 Try to break it ---------- */
{
  type Kind = "fresh" | "replay" | "edited" | "phish";
  const picker = byId("attack-input");
  const scene = byId("attack-scene");
  const expect = byId("attack-expect");
  const bodyEl = byId("attack-body");
  const checksEl = byId("attack-checks");
  const status = byId("attack-status");
  const SCENE: Record<Kind, string> = {
    fresh: "You sign in. Your device signed today's challenge",
    replay: "An attacker sends a login they copied yesterday",
    edited: "An attacker pastes today's challenge into yesterday's login",
    phish: `A lookalike site, ${FAKE_ORIGIN.slice(8)}, passed today's challenge to your device`,
  };
  const FAIL: Record<keyof Checks, string> = { sig: "401 bad signature", challenge: "401 old challenge", origin: "401 wrong site" };

  // The server's current challenge, and every assertion the attacker could send.
  const setup = (async () => {
    const acc = await account();
    const today = b64url(randomBytes(16));
    const yesterday = b64url(randomBytes(16));
    const get = (challenge: string, origin = ORIGIN): ClientData => ({ type: "webauthn.get", challenge, origin });
    const [fresh, old, phish] = await Promise.all([
      sign(acc.keys.privateKey, get(today)),
      sign(acc.keys.privateKey, get(yesterday)),
      sign(acc.keys.privateKey, get(today, FAKE_ORIGIN)),
    ]);
    const sent: Record<Kind, Assertion> = {
      fresh,
      replay: old,
      edited: { clientData: { ...old.clientData, challenge: today }, signature: old.signature },
      phish,
    };
    return { acc, today, sent };
  })();

  let kind: Kind = "fresh";
  let seq = 0;
  let first = true;

  async function paint() {
    const id = ++seq;
    const { acc, today, sent } = await setup;
    const a = sent[kind];
    const c = await check(acc.keys.publicKey, a, today);
    if (id !== seq) return;
    const bad = (["sig", "challenge", "origin"] as const).find((k) => !c[k]) ?? null;
    const hl = bad === "sig" ? (kind === "edited" ? "challenge" : "signature") : bad;

    scene.textContent = SCENE[kind];
    expect.textContent = today;
    bodyEl.innerHTML = jsonHtml({ ...a.clientData, signature: hex(a.signature, 16) }, hl);
    checksEl.innerHTML =
      row(c.sig, c.sig ? "Signature matches the stored public key" : "Signature doesn't match what's in it now") +
      (c.sig ? row(c.challenge, c.challenge ? "Challenge is today's" : "Challenge was already used") : "") +
      (c.sig && c.challenge ? row(c.origin, c.origin ? `Signed for ${ORIGIN}` : `Signed for ${FAKE_ORIGIN}, not ${RP}`) : "");
    status.className = `status ${bad ? "bad" : "ok"}`;
    status.innerHTML = bad ? `${svg("x")}${FAIL[bad]}` : `${svg("check")}200 signed in as ana`;
    if (!first) flash(bodyEl);
    first = false;

    const tags = !bad ? ["sig", "challenge", "origin", "ok"] : bad === "sig" ? ["sig", "sigbad"] : bad === "challenge" ? ["sig", "challenge", "challengebad"] : ["sig", "challenge", "origin", "originbad"];
    lightCode("finish", tags);
  }

  picker.addEventListener("valuechange", (e) => {
    kind = ((e as CustomEvent<{ value: string | null }>).detail.value ?? kind) as Kind;
    paint();
  });
  paint();
}
