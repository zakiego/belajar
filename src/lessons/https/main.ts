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
  CA_NAME,
  HOST,
  certificates,
  checkCert,
  ecdhPair,
  hex,
  hexDump,
  open,
  randomKey,
  rawKey,
  rawPublic,
  seal,
  sessionKeyFrom,
  sharedSecret,
  type Bytes,
  type CertKind,
} from "./crypto";
import { copy } from "./copy";

const T = pick(copy);
const B = T.boxes;
const OPS = {
  aes: (op: string, icon: "lock" | "key", dur = 1200): PipeNode => ({ op, icon, dur, color: "var(--accent)" }),
  verify: (dur = 1200): PipeNode => ({ op: T.ops.verify, icon: "shield", dur, color: "var(--green)" }),
  ecdh: (dur = 1200): PipeNode => ({ op: "ECDH", icon: "key", dur, color: "var(--amber)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const dots = (n: number) => "•".repeat(Math.max(1, Math.min(n, 12)));

/* ---------- 01 HTTP vs HTTPS on the wire ---------- */
{
  const root = byId("flow-wire");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { password: "", key: null as CryptoKey | null, sealed: null as { iv: Bytes; data: Bytes } | null };
  const light = (tag: string | null) => {
    lightCode("client", tag);
    lightCode("server", tag);
  };
  const body = () => JSON.stringify({ password: state.password });
  const request = () => `POST /login HTTP/1.1\nHost: ${HOST}\nContent-Type: application/json\n\n${body()}`;
  const requestHtml = () =>
    esc(request()).replace(esc(JSON.stringify(state.password)), `<span class="hl">${esc(JSON.stringify(state.password))}</span>`);
  const input = () => panel.querySelector("input");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.wire.write,
      button: T.wire.sendHttp,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label(T.wire.loginForm, ` <b>http://${HOST}</b>`)}
          <ui-field class="field"><ui-field-label>${T.wire.password}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" class="masked" type="text" value="${esc(state.password)}" placeholder="${T.wire.passwordPlaceholder}" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.password = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: T.wire.sending,
      caption: T.wire.anyoneReads,
      button: T.wire.sendHttps,
      async enter(ctx) {
        light("http");
        flow.active("browser");
        panel.innerHTML = `${label(T.wire.request, ` <b>http://${HOST}/login</b>`)}<pre class="wire">${requestHtml()}</pre>`;
        await flow.move(ctx, "browser", "wifi", `password: ${short(state.password, 10)}`, "bad");
        flow.active("wifi");
        panel.innerHTML = `${label(T.wire.wifiSees)}<pre class="wire">${requestHtml()}</pre>
          <div class="check-row bad reveal">${svg("x")}${T.wire.plainText}</div>`;
        await flow.move(ctx, "wifi", "server", `password: ${short(state.password, 10)}`, "bad");
        flow.active("server");
      },
    },
    {
      pending: T.wire.encrypting,
      caption: T.wire.httpsSees,
      button: T.wire.openOnServer,
      async enter(ctx) {
        light("https");
        flow.active("browser");
        state.key ??= await ctx.run(randomKey());
        const sealed = (state.sealed = await ctx.run(seal(state.key, request())));
        const p = pipe([{ k: B.request, v: "POST /login" }, OPS.aes("AES-GCM", "lock"), { k: B.sealed, v: hex(sealed.data, 12), cls: "sealed" }]);
        panel.innerHTML = `${label(T.wire.encryptWithKey, `<a href="#handshake">${T.wire.whereKey}</a>`)}${p.html}`;
        await ctx.wait(p.end + 300);
        await flow.move(ctx, "browser", "wifi", hex(sealed.data, 6), "token");
        flow.active("wifi");
        panel.innerHTML = `${label(T.wire.wifiSees)}
          <p class="mono" style="margin:0 0 8px"><span style="color:var(--muted)">${T.wire.to}</span> ${HOST}:443 <span style="color:var(--muted)">· ${T.wire.bytes(sealed.data.length)}</span></p>
          <p class="hexdump">${hexDump(sealed.data, 64)}</p>
          <div class="check-row ok reveal">${svg("check")}${T.wire.justBytes}</div>`;
        await flow.move(ctx, "wifi", "server", hex(sealed.data, 6), "token");
        flow.active("server");
      },
    },
    {
      pending: T.wire.decrypting,
      caption: T.wire.onlyServer,
      button: T.wire.startOver,
      async enter(ctx) {
        light("decrypt");
        flow.active("server");
        const { iv, data } = state.sealed!;
        const text = await ctx.run(open(state.key!, iv, data));
        const p = pipe([{ k: B.sealed, v: hex(data, 12), cls: "sealed" }, OPS.aes("AES-GCM", "key"), { k: B.request, v: "POST /login" }]);
        panel.innerHTML = `${label(T.wire.server)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<pre class="wire reveal" style="margin-top:14px">${esc(text)}</pre>`);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Handshake ---------- */
{
  const root = byId("flow-handshake");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = {
    browser: null as CryptoKeyPair | null,
    server: null as CryptoKeyPair | null,
    browserPub: "",
    serverPub: "",
    secret: null as Bytes | null,
  };
  const light = (tag: string | null) => lightCode("handshake", tag);

  const steps: Step[] = [
    {
      caption: T.handshake.neverMet,
      button: T.handshake.sayHello,
      enter() {
        light(null);
        flow.active(null);
        panel.innerHTML = `${label(T.handshake.goal)}<p style="margin:0">${T.handshake.goalText}</p>`;
      },
    },
    {
      pending: T.handshake.sayingHello,
      caption: T.handshake.browserSends,
      button: T.handshake.serverAnswers,
      async enter(ctx) {
        light("hello");
        flow.active("browser");
        state.browser = await ctx.run(ecdhPair());
        state.browserPub = hex(await ctx.run(rawPublic(state.browser.publicKey)));
        panel.innerHTML = `${label("ClientHello")}<pre class="json">${jsonHtml({
          version: "TLS 1.3",
          ciphers: ["AES_128_GCM", "CHACHA20_POLY1305"],
          server_name: HOST,
          key_share: short(state.browserPub, 22),
        })}</pre>`;
        await flow.move(ctx, "browser", "server", "ClientHello");
        flow.active("server");
      },
    },
    {
      pending: T.handshake.answering,
      caption: T.handshake.serverSends,
      button: T.handshake.checkCert,
      async enter(ctx) {
        light("serverhello");
        flow.active("server");
        state.server = await ctx.run(ecdhPair());
        state.serverPub = hex(await ctx.run(rawPublic(state.server.publicKey)));
        panel.innerHTML = `${label("ServerHello")}<pre class="json">${jsonHtml({
          cipher: "AES_128_GCM",
          key_share: short(state.serverPub, 22),
          certificate: T.handshake.signedBy(HOST, CA_NAME),
        })}</pre>`;
        await flow.move(ctx, "server", "browser", "ServerHello + cert", "token");
        flow.active("browser");
      },
    },
    {
      pending: T.handshake.checking,
      caption: T.handshake.trusted(HOST),
      button: T.handshake.makeKey,
      async enter(ctx) {
        light("cert");
        flow.active("browser");
        const { certs } = await ctx.run(certificates());
        const check = await ctx.run(checkCert(certs.real));
        const ok = check.sig && check.name && check.date;
        const p = pipe([{ k: B.certificate, v: HOST }, OPS.verify(1200), { k: B.signedBy, v: CA_NAME }]);
        panel.innerHTML = `${label(T.handshake.certificate, `<a href="#cert">${T.handshake.whatIfFake}</a>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${T.handshake.sigMatches(CA_NAME)}</div>`);
      },
    },
    {
      pending: T.handshake.mixing,
      caption: T.handshake.eachSide,
      button: T.handshake.finish,
      async enter(ctx) {
        light("secret");
        flow.active(["browser", "server"]);
        const [a, b] = await ctx.run(
          Promise.all([sharedSecret(state.browser!.privateKey, state.server!.publicKey), sharedSecret(state.server!.privateKey, state.browser!.publicKey)]),
        );
        state.secret = a;
        const browserPipe = pipe([{ k: B.myPrivate, v: dots(12) }, OPS.ecdh(1100), { k: B.secret, v: hex(a, 8), cls: "secret" }]);
        const serverPipe = pipe([{ k: B.myPrivate, v: dots(12) }, OPS.ecdh(1100), { k: B.secret, v: hex(b, 8), cls: "secret" }], 300);
        panel.innerHTML = `${label(T.handshake.browser, `<span class="side-hint">${T.handshake.plusServerPub}</span>`)}${browserPipe.html}
          <div style="margin-top:16px">${label(T.handshake.server, `<span class="side-hint">${T.handshake.plusBrowserPub}</span>`)}${serverPipe.html}</div>`;
        await ctx.wait(serverPipe.end + 300);
        const same = hex(a) === hex(b);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${same ? "ok" : "bad"} reveal">${svg(same ? "check" : "x")}${T.handshake.sameSecret}</div>`);
      },
    },
    {
      pending: T.handshake.finishing,
      caption: T.handshake.neverCrossed,
      button: T.handshake.startOver,
      async enter(ctx) {
        light("finish");
        flow.active(["browser", "server"]);
        const key = await ctx.run(sessionKeyFrom(state.secret!));
        const raw = await ctx.run(rawKey(key));
        panel.innerHTML = `${label(T.handshake.networkSaw)}
          <div class="ledger">
            <div><span class="lab">${T.handshake.sent}</span><span>${T.handshake.sentWhat}</span></div>
            <div class="kept"><span class="lab">${T.handshake.kept}</span><span>${T.handshake.keptWhat}</span></div>
          </div>
          <div class="reveal" style="margin-top:16px">${label(T.handshake.sessionKey)}<p class="mono" style="margin:0;color:var(--accent);word-break:break-all">${hex(raw)}</p></div>`;
        await flow.move(ctx, "browser", "server", "Finished", "token");
        await flow.move(ctx, "server", "browser", "Finished", "token");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("lock")}${T.handshake.done}</div>`);
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}

/* ---------- 03 Sealed records ---------- */
{
  const input = byId("msg-input") as HTMLInputElement;
  const keyEl = byId("rec-key");
  const ivEl = byId("rec-iv");
  const sealedEl = byId("rec-sealed");
  const status = byId("rec-status");
  const flipWrap = byId("flip-wrap");
  const flipBtn = flipWrap.querySelector("button")!;
  const TAG = 16;
  const keyPromise = randomKey();
  let current: { iv: Bytes; data: Bytes } | null = null;
  let flipped = false;
  let seq = 0;

  const sealedHtml = (data: Uint8Array) => {
    const cut = data.length - TAG;
    const ct = hex(data.slice(0, cut));
    const tg = hex(data.slice(cut));
    return `<span class="ct">${ct}</span><span class="tg">${tg}</span>`;
  };

  async function paint() {
    const id = ++seq;
    const key = await keyPromise;
    const text = input.value;
    if (!text) {
      current = null;
      flipped = false;
      ivEl.textContent = "-";
      sealedEl.textContent = "-";
      status.className = "status";
      status.textContent = T.records.empty;
      flipWrap.toggleAttribute("disabled", true);
      flipBtn.textContent = T.records.flip;
      lightCode("encrypt", null);
      return;
    }
    if (!flipped || !current) current = await seal(key, text);
    if (id !== seq) return;
    const data = flipped ? current.data.map((b, i) => (i === 0 ? b ^ 0x01 : b)) : current.data;
    ivEl.textContent = hex(current.iv);
    sealedEl.innerHTML = sealedHtml(data);
    flipWrap.toggleAttribute("disabled", false);
    flipBtn.textContent = flipped ? T.records.undo : T.records.flip;
    let opened: string | null = null;
    try {
      opened = await open(key, current.iv, data);
    } catch {
      opened = null;
    }
    if (id !== seq) return;
    status.className = `status ${opened === null ? "bad" : "ok"}`;
    status.innerHTML = opened === null ? `${svg("x")}${T.records.rejects}` : `${svg("check")}${T.records.opens} ${esc(short(opened, 28))}`;
    lightCode("encrypt", flipped ? ["open", "fail"] : ["iv", "seal", "open"]);
  }

  keyPromise.then(async (k) => {
    keyEl.textContent = hex(await rawKey(k));
  });
  input.addEventListener("input", () => {
    flipped = false;
    paint().then(() => flash(ivEl));
  });
  flipWrap.addEventListener("action", () => {
    if (!current) return;
    flipped = !flipped;
    paint().then(() => flash(sealedEl.querySelector(".ct") ?? sealedEl.querySelector(".tg")));
  });
  paint();
}

/* ---------- 04 Certificates ---------- */
{
  const picker = byId("cert-input");
  const addr = byId("addr");
  const addrIcon = byId("addr-icon");
  const verdict = byId("addr-verdict");
  const bodyEl = byId("cert-body");
  const checksEl = byId("cert-checks");
  const SIG_NOTE: Record<CertKind, string> = {
    real: T.cert.trusted(CA_NAME),
    attacker: T.cert.claims(CA_NAME),
    other: T.cert.trusted(CA_NAME),
    expired: T.cert.trusted(CA_NAME),
  };
  let kind: CertKind = "real";
  let seq = 0;
  let first = true;

  async function paint() {
    const id = ++seq;
    const { certs } = await certificates();
    const cert = certs[kind];
    const c = await checkCert(cert);
    if (id !== seq) return;
    const ok = c.sig && c.name && c.date;
    const bad = !c.sig ? "sig" : !c.name ? "name" : !c.date ? "date" : null;

    bodyEl.innerHTML = jsonHtml({ ...cert.body, signature: hex(cert.signature, 12) }, bad === "name" ? "subject" : bad === "date" ? "notAfter" : bad === "sig" ? "signature" : null);
    const row = (pass: boolean, text: string) => `<div class="check-row ${pass ? "ok" : "bad"}">${svg(pass ? "check" : "x")}${text}</div>`;
    checksEl.innerHTML =
      row(c.sig, SIG_NOTE[kind]) +
      (c.sig ? row(c.name, c.name ? T.cert.madeFor(HOST) : T.cert.madeForOther(cert.body.subject, HOST)) : "") +
      (c.sig && c.name ? row(c.date, c.date ? T.cert.validUntil(cert.body.notAfter) : T.cert.expiredOn(cert.body.notAfter)) : "");

    addr.classList.toggle("bad", !ok);
    addrIcon.innerHTML = svg(ok ? "lock" : "warning");
    verdict.textContent = ok ? T.cert.secure : T.cert.notPrivate;
    if (!first) flash(addr);
    first = false;

    const tags = ok ? ["sig", "name", "date", "ok"] : bad === "sig" ? ["sig", "sigbad"] : bad === "name" ? ["sig", "name", "namebad"] : ["sig", "name", "date", "datebad"];
    lightCode("cert", tags);
  }

  picker.addEventListener("valuechange", (e) => {
    kind = ((e as CustomEvent<{ value: string | null }>).detail.value ?? kind) as CertKind;
    paint();
  });
  paint();
}
