import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { pick } from "../../kit/lang";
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
import { copy } from "./copy";

const T = pick(copy);

const OPS = {
  keygen: (dur = 1400): PipeNode => ({ op: T.ops.newKeyPair, icon: "key", dur, color: "var(--amber)" }),
  sign: (dur = 1400): PipeNode => ({ op: T.ops.unlockSign, icon: "fingerprint", dur, color: "var(--amber)" }),
  verify: (dur = 1200): PipeNode => ({ op: T.ops.verify, icon: "shield", dur, color: "var(--green)" }),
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
      caption: T.register.pick,
      button: T.register.makePasskey,
      validate() {
        const el = input()!;
        el.setCustomValidity(state.name.trim() ? "" : T.register.pickUsername);
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label(T.register.signUp, ` <b>${ORIGIN}</b>`)}
          <ui-field class="field"><ui-field-label>${T.register.username}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.name)}" placeholder="${T.register.pickUsername}" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
          <p class="mono" style="margin:12px 0 0;color:var(--muted)">${T.register.noPassword}</p>`;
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
      pending: T.register.asking,
      caption: T.register.answers,
      button: T.register.askDevice,
      async enter(ctx) {
        light("options");
        flow.active("browser");
        const name = state.name.trim();
        panel.innerHTML = `${label(T.register.request, ` <b>POST /register/start</b>`)}<pre class="json">${jsonHtml({ name })}</pre>`;
        await flow.move(ctx, "browser", "server", `name: ${short(name, 10)}`);
        flow.active("server");
        state.challenge = b64url(randomBytes(16));
        state.userId = b64url(randomBytes(8));
        panel.innerHTML = `${label(T.register.response)}<pre class="json">${jsonHtml({ challenge: state.challenge, userId: state.userId, rp: RP })}</pre>`;
        await flow.move(ctx, "server", "browser", T.register.challenge, "token");
        flow.active("browser");
      },
    },
    {
      pending: T.register.making,
      caption: T.register.makesPair,
      button: T.register.sendPublic,
      async enter(ctx) {
        light("create");
        flow.active("browser");
        await flow.move(ctx, "browser", "device", "create()");
        flow.active("device");
        const keys = (state.keys = await ctx.run(newPasskey()));
        state.pub = hex(await ctx.run(rawPublic(keys.publicKey)));
        state.credId = b64url(randomBytes(16));
        const p = pipe([{ k: T.register.site, v: RP }, OPS.keygen(), { k: T.register.keyPair, v: T.register.publicPrivate }]);
        panel.innerHTML = `${label("ECDSA P-256", `<span style="font-weight:400">${T.register.madeBy}</span>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="pk-ledger reveal">
            <div class="kept"><span class="lab">${T.register.kept}</span><span>${T.register.privateKey} <span class="mono">${dots()}</span>, ${T.register.neverLeaves}</span></div>
            <div><span class="lab">${T.register.sent}</span><span>${T.register.publicKey} <span class="mono">${short(state.pub, 28)}</span></span></div>
          </div>`,
        );
      },
    },
    {
      pending: T.register.sending,
      caption: T.register.onlyPublic,
      button: T.register.saveIt,
      async enter(ctx) {
        light("send");
        flow.active("device");
        panel.innerHTML = `${label(T.register.request, ` <b>POST /register/finish</b>`)}<pre class="json">${jsonHtml({
          id: state.credId,
          publicKey: short(state.pub, 24),
          challenge: state.challenge,
          origin: ORIGIN,
        })}</pre>`;
        await flow.move(ctx, "device", "browser", T.register.publicKey, "token");
        flow.active("browser");
        await flow.move(ctx, "browser", "server", T.register.publicKey, "token");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", row(true, T.register.sameChallenge, " reveal"));
      },
    },
    {
      caption: T.register.keeps,
      button: T.register.startOver,
      async enter(ctx) {
        light("store");
        flow.active("server");
        panel.innerHTML = `${label(T.register.databaseRow)}<pre class="json">${jsonHtml({ user: state.name.trim(), id: state.credId, publicKey: short(state.pub, 24) })}</pre>`;
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", row(true, T.register.noPasswordToSteal, " reveal"));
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
      caption: T.signin.hasKey,
      button: T.signin.signIn,
      async enter(ctx) {
        light(null);
        flow.active("server");
        const acc = await ctx.run(account());
        panel.innerHTML = `${label(T.signin.databaseRow, `<a href="#register">${T.signin.howGotThere}</a>`)}<pre class="json">${jsonHtml({
          user: USER,
          id: acc.id,
          publicKey: short(acc.publicHex, 24),
        })}</pre>`;
      },
    },
    {
      pending: T.signin.askingChallenge,
      caption: T.signin.fresh,
      button: T.signin.signIt,
      async enter(ctx) {
        light("challenge");
        flow.active("browser");
        panel.innerHTML = `${label(T.signin.request, ` <b>POST /login/start</b>`)}`;
        await flow.move(ctx, "browser", "server", T.signin.start);
        flow.active("server");
        state.challenge = b64url(randomBytes(16));
        panel.innerHTML = `${label(T.signin.challengeLabel)}<p class="pk-challenge reveal">${state.challenge}</p>`;
        await flow.move(ctx, "server", "browser", T.signin.challenge, "token");
        flow.active("browser");
      },
    },
    {
      pending: T.signin.signing,
      caption: T.signin.unlock,
      button: T.signin.sendBack,
      async enter(ctx) {
        light("sign");
        flow.active("browser");
        const clientData: ClientData = { type: "webauthn.get", challenge: state.challenge, origin: ORIGIN };
        panel.innerHTML = `${label(T.signin.whatSigned)}<pre class="json">${jsonHtml(clientData)}</pre>`;
        await flow.move(ctx, "browser", "device", T.signin.challenge, "token");
        flow.active("device");
        const acc = await ctx.run(account());
        const a = (state.assertion = await ctx.run(sign(acc.keys.privateKey, clientData)));
        const p = pipe([{ k: T.signin.challenge, v: short(state.challenge, 10) }, OPS.sign(), { k: T.signin.signature, v: hex(a.signature, 10), cls: "pk-sig" }]);
        panel.insertAdjacentHTML("beforeend", p.html);
        await ctx.wait(p.end);
      },
    },
    {
      pending: T.signin.sending,
      caption: T.signin.backGoes,
      button: T.signin.checkIt,
      async enter(ctx) {
        light("send");
        flow.active("device");
        const a = state.assertion!;
        panel.innerHTML = `${label(T.signin.request, ` <b>POST /login/finish</b>`)}<pre class="json">${jsonHtml({
          ...a.clientData,
          signature: hex(a.signature, 16),
        })}</pre>`;
        await flow.move(ctx, "device", "browser", T.signin.signature, "token");
        flow.active("browser");
        await flow.move(ctx, "browser", "server", T.signin.signature, "token");
        flow.active("server");
      },
    },
    {
      pending: T.signin.checking,
      caption: T.signin.youreAna,
      button: T.signin.startOver,
      async enter(ctx) {
        light("verify");
        flow.active("server");
        const acc = await ctx.run(account());
        const a = state.assertion!;
        const c = await ctx.run(check(acc.keys.publicKey, a, state.challenge));
        const p = pipe([{ k: T.signin.signature, v: hex(a.signature, 10), cls: "pk-sig" }, OPS.verify(), { k: T.signin.publicKey, v: short(acc.publicHex, 12), cls: "pk-pub" }]);
        panel.innerHTML = `${label(T.signin.verifyStored)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          row(c.sig, T.signin.sigMatches, " reveal") +
            row(c.challenge, T.signin.signedJustSent, " reveal") +
            row(c.origin, T.signin.originIs(ORIGIN), " reveal"),
        );
        await ctx.wait(700);
        light(["verify", "ok"]);
        await flow.move(ctx, "server", "browser", T.signin.signedIn(USER), "ok");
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
    fresh: T.attack.fresh,
    replay: T.attack.replay,
    edited: T.attack.edited,
    phish: T.attack.phish(FAKE_ORIGIN.slice(8)),
  };
  const FAIL: Record<keyof Checks, string> = { sig: T.attack.failSig, challenge: T.attack.failChallenge, origin: T.attack.failOrigin };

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
      row(c.sig, c.sig ? T.attack.sigMatches : T.attack.sigNoMatch) +
      (c.sig ? row(c.challenge, c.challenge ? T.attack.today : T.attack.used) : "") +
      (c.sig && c.challenge ? row(c.origin, c.origin ? T.attack.signedFor(ORIGIN) : T.attack.signedForNot(FAKE_ORIGIN, RP)) : "");
    status.className = `status ${bad ? "bad" : "ok"}`;
    status.innerHTML = bad ? `${svg("x")}${FAIL[bad]}` : `${svg("check")}${T.attack.signedInAs("ana")}`;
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
