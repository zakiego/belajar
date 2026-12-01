import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label, short } from "../../kit/util";
import { DEMO, PRIMES, crack, decryptBytes, encryptBytes, makeKeys, modPow } from "./rsa";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const enc = new TextEncoder();
const dec = new TextDecoder();
const row = (ok: boolean, text: string, extra = "") => `<div class="check-row ${ok ? "ok" : "bad"}${extra}">${svg(ok ? "check" : "x")}${text}</div>`;
// A byte or code point as a character, when it prints as one.
const glyph = (n: number) => ((n >= 33 && n <= 126) || (n >= 161 && n < 0xd800) ? String.fromCodePoint(n) : "·");
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0));

/* ---------- 01 Encrypt with the public key ---------- */
{
  const root = byId("flow-pkc");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const { n, e, d } = DEMO;
  const state = { message: "", bytes: new Uint8Array(), cipher: [] as number[] };
  const light = (tag: string | null) => {
    lightCode("pkc-keys", tag);
    lightCode("pkc-send", tag);
  };
  const input = () => panel.querySelector("input");
  const ledger = (cls = "") => `<div class="pkc-ledger ${cls}">
      <div><span class="lab">${T.flow.publicKey}</span><span><b>(n ${n}, e ${e})</b> ${T.flow.shareAnyone}</span></div>
      <div class="kept"><span class="lab">${T.flow.privateKey}</span><span><b>d ${d}</b> ${T.flow.neverLeaves}</span></div>
    </div>`;
  const cipherText = (list: number[], max = 10) => list.slice(0, max).join(", ") + (list.length > max ? ", …" : "");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.flow.wantsPrivate,
      button: T.flow.makePair,
      enter() {
        light(null);
        flow.active("bob");
        panel.innerHTML = `${label(T.flow.bobsLaptop)}<p class="mono" style="margin:0;color:var(--muted)">${T.flow.noKeys}</p>`;
      },
    },
    {
      pending: T.flow.making,
      caption: T.flow.twoPrimes,
      button: T.flow.publish,
      async enter(ctx) {
        light("keys");
        flow.active("bob");
        const p = pipe([{ k: "p, q", v: `${DEMO.p}, ${DEMO.q}` }, { op: T.flow.multiply, icon: "key", dur: 1200, color: "var(--amber)" }, { k: "n", v: String(n) }]);
        panel.innerHTML = `${label(T.flow.bobsLaptop)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", ledger("reveal"));
      },
    },
    {
      pending: T.flow.publishing,
      caption: T.flow.anyoneHas,
      button: T.flow.write,
      async enter(ctx) {
        light("publish");
        flow.active("bob");
        panel.innerHTML = `${label(T.flow.bobsLaptop)}${ledger()}`;
        await flow.move(ctx, "bob", "ana", `(${n}, ${e})`, "token");
        flow.active(["ana", "eve", "bob"]);
        panel.innerHTML = `${label(T.flow.whoHas)}<div class="compare reveal" style="margin-top:0">
            <div><span class="lab">${T.page.ana}</span><span class="val">${T.flow.onlyPublic}</span></div>
            <div><span class="lab">Eve</span><span class="val">${T.flow.onlyPublic}</span></div>
            <div><span class="lab">${T.page.bob}</span><span class="val">${T.flow.bothKeys}</span></div>
          </div>`;
      },
    },
    {
      caption: T.flow.anaWrites,
      button: T.flow.encryptIt,
      validate() {
        const el = input()!;
        el.setCustomValidity(state.message.trim() ? "" : T.flow.needText);
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("ana");
        panel.innerHTML = `${label(T.page.ana, ` <b>(n ${n}, e ${e})</b>`)}
          <ui-field class="field"><ui-field-label>${T.flow.message}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.message)}" placeholder="${T.flow.placeholder}" maxlength="24" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => {
          state.message = el.value;
          el.setCustomValidity("");
        });
        el.addEventListener("keydown", (ev) => {
          if (ev.key !== "Enter") return;
          ev.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: T.flow.encrypting,
      caption: T.flow.eachByte,
      button: T.flow.send,
      async enter(ctx) {
        light("encrypt");
        flow.active("ana");
        state.bytes = enc.encode(state.message.trim());
        state.cipher = encryptBytes(state.bytes, DEMO);
        const show = 6;
        const rows = [...state.bytes].slice(0, show).map(
          (m, i) =>
            `<div class="pkc-row reveal" style="--d:${i * 160}ms"><span>${esc(glyph(m))}</span><span>${m}</span><span class="pkc-dim">${m}^${e} mod ${n}</span><span class="pkc-c">${state.cipher[i]}</span></div>`,
        );
        const more = state.bytes.length > show ? `<p class="pkc-more reveal" style="--d:${show * 160}ms">${T.flow.moreBytes(state.bytes.length - show)}</p>` : "";
        panel.innerHTML = `${label(T.page.ana, ` <b>"${esc(short(state.message.trim(), 24))}"</b>`)}<div class="pkc-table">
            <div class="pkc-row pkc-th"><span></span><span>m</span><span>m^e mod n</span><span>c</span></div>${rows.join("")}</div>${more}`;
        await ctx.wait(Math.min(show, state.bytes.length) * 160 + 600);
      },
    },
    {
      pending: T.flow.sending,
      caption: T.flow.eveSees,
      button: T.flow.decrypt,
      async enter(ctx) {
        light("send");
        flow.active("ana");
        panel.innerHTML = `${label(T.flow.cipher)}<pre class="pkc-wire">[${cipherText(state.cipher)}]</pre>`;
        await flow.move(ctx, "ana", "bob", `[${cipherText(state.cipher, 3)}]`, "token");
        flow.active(["eve", "bob"]);
        panel.innerHTML = `${label(T.flow.whatEveSees)}<pre class="pkc-wire">[${cipherText(state.cipher)}]\n<span class="pkc-dim">public key (n ${n}, e ${e})</span></pre>
          ${row(false, T.flow.needsD, " reveal")}${row(false, T.flow.factorHard, " reveal")}`;
      },
    },
    {
      pending: T.flow.decrypting,
      caption: T.flow.bobReads,
      button: T.flow.startOver,
      async enter(ctx) {
        light("decrypt");
        flow.active("bob");
        const plain = dec.decode(new Uint8Array(decryptBytes(state.cipher, DEMO)));
        const p = pipe([
          { k: T.flow.cipher, v: cipherText(state.cipher, 3) },
          { op: `c^${d} mod n`, icon: "key", dur: 1200, color: "var(--green)" },
          { k: T.flow.plain, v: esc(plain), cls: "pkc-plain" },
        ]);
        panel.innerHTML = `${label(T.page.bob, ` <b>d ${d}</b>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", row(true, T.flow.onlyD, " reveal"));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Your own key pair ---------- */
{
  const keysEl = byId("k-keys");
  const mathEl = byId("k-math");
  const status = byId("k-status");
  const crackEl = byId("k-crack");
  const letterEl = byId("k-letter") as HTMLInputElement;
  let pi = 11;
  let qi = 9;
  let using: "d" | "e" = "d";
  let last = "";

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };
  const light = (tags: string[] | null) => {
    const key = (tags ?? []).join();
    if (key === last) return;
    last = key;
    lightCode("pkc-rsa", tags);
    lightCode("pkc-crack", tags ? "crack" : null);
  };

  function paint() {
    const p = PRIMES[pi];
    const q = PRIMES[qi];
    byId("k-p-now").textContent = `p = ${p}`;
    byId("k-q-now").textContent = `q = ${q}`;
    if (p === q) {
      keysEl.innerHTML = `<div><span class="lab">n</span><span class="val bad">${T.keys.samePrime}</span></div>`;
      mathEl.textContent = "";
      crackEl.textContent = "";
      setStatus("bad", `${svg("warning")}${T.keys.samePrime}`);
      return light(null);
    }
    const k = makeKeys(p, q);
    keysEl.innerHTML = `
      <div><span class="lab">n = p × q</span><span class="val">${k.n}</span></div>
      <div><span class="lab">phi</span><span class="val">${k.phi} <span class="pkc-dim">= ${p - 1} × ${q - 1}</span></span></div>
      <div><span class="lab">public</span><span class="val pkc-pub">(n ${k.n}, e ${k.e})</span></div>
      <div><span class="lab">private</span><span class="val pkc-priv">d ${k.d} <span class="pkc-dim">(${k.e} × ${k.d}) mod ${k.phi} = 1</span></span></div>`;
    const found = crack(k.n)!;
    crackEl.textContent = T.keys.found(k.n, found.p, found.q, found.tries);

    const letter = letterEl.value;
    if (!letter) {
      mathEl.textContent = "";
      setStatus("", T.keys.typeLetter);
      return light(["keys"]);
    }
    const m = letter.codePointAt(0)!;
    if (m >= k.n) {
      mathEl.textContent = `m = ${m}  ('${letter}')`;
      setStatus("bad", `${svg("warning")}${T.keys.tooBig(m, k.n)}`);
      return light(["keys"]);
    }
    const c = modPow(m, k.e, k.n);
    const exp = using === "d" ? k.d : k.e;
    const back = modPow(c, exp, k.n);
    const ok = back === m;
    mathEl.innerHTML = `m    = ${m}  ('${esc(letter)}')
c    = ${m}^${k.e} mod ${k.n} = <span class="pkc-c">${c}</span>
back = ${c}^${exp} mod ${k.n} = <span class="${ok ? "pkc-ok" : "pkc-bad"}">${back}</span>  ('${esc(glyph(back))}')`;
    setStatus(ok ? "ok" : "bad", `${svg(ok ? "check" : "x")}${ok ? T.keys.roundTrip : T.keys.wrongKey}`);
    light(["keys", "encrypt", using === "d" ? "decrypt" : "wrong"]);
  }

  byId("k-p").addEventListener("valuechange", (ev) => {
    pi = Number((ev as CustomEvent<{ value: number }>).detail.value);
    paint();
    flash(keysEl);
  });
  byId("k-q").addEventListener("valuechange", (ev) => {
    qi = Number((ev as CustomEvent<{ value: number }>).detail.value);
    paint();
    flash(keysEl);
  });
  byId("k-with").addEventListener("valuechange", (ev) => {
    using = (ev as CustomEvent<{ value: string | null }>).detail.value === "e" ? "e" : "d";
    paint();
    flash(mathEl);
  });
  letterEl.addEventListener("input", () => {
    paint();
    flash(mathEl);
  });
  paint();
}

/* ---------- 03 Real-size RSA ---------- */
{
  const input = byId("r-input") as HTMLInputElement;
  const keyEl = byId("r-key");
  const log = byId("r-log");
  const status = byId("r-status");
  const entries: { text: string; cipher: Uint8Array<ArrayBuffer> }[] = [];
  let keys: Promise<CryptoKeyPair> | undefined;
  let busy = false;

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };
  keyEl.innerHTML = `<div><span class="lab">n, e</span><span class="val pkc-dim">${T.real.keyLater}</span></div>`;
  log.innerHTML = `<li class="pkc-empty">${T.real.empty}</li>`;

  const getKeys = () =>
    (keys ??= (async () => {
      setStatus("", T.real.making);
      const k = (await crypto.subtle.generateKey(
        { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
        false,
        ["encrypt", "decrypt"],
      )) as CryptoKeyPair;
      const jwk = await crypto.subtle.exportKey("jwk", k.publicKey);
      const nBytes = fromB64url(jwk.n!);
      keyEl.innerHTML = `
        <div><span class="lab">n</span><span class="val">${short(hex(nBytes), 40)} <span class="pkc-dim">${T.real.bits(nBytes.length * 8)}</span></span></div>
        <div><span class="lab">e</span><span class="val">65537 <span class="pkc-dim">(${esc(jwk.e)})</span></span></div>
        <div><span class="lab">d</span><span class="val pkc-dim">${T.real.stays}</span></div>`;
      flash(keyEl);
      return k;
    })());

  function paintLog() {
    log.innerHTML = entries
      .map(
        (en, i) =>
          `<li class="${i === 0 ? "reveal new" : ""}"><span class="pkc-msg">"${esc(short(en.text, 16))}"</span><span class="pkc-cipher">${b64(en.cipher).slice(0, 36)}…</span><span class="pkc-size">${T.real.bytes(en.cipher.length)}</span></li>`,
      )
      .join("");
  }

  input.addEventListener("input", () => input.setCustomValidity(""));
  byId("r-encrypt").addEventListener("action", async () => {
    if (busy) return;
    const text = input.value;
    if (!text.trim()) {
      input.setCustomValidity(T.real.needText);
      input.reportValidity();
      return;
    }
    const bytes = enc.encode(text);
    if (bytes.length > 190) return setStatus("bad", `${svg("warning")}${T.real.tooLong(bytes.length)}`);
    busy = true;
    try {
      const k = await getKeys();
      const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "RSA-OAEP" }, k.publicKey, bytes));
      entries.unshift({ text, cipher });
      entries.length = Math.min(entries.length, 4);
      paintLog();
      const repeat = entries.length > 1 && entries[0].text === entries[1].text;
      setStatus("ok", `${svg(repeat ? "dice" : "lock")}${repeat ? T.real.different : T.real.encrypted}`);
      lightCode("pkc-real", ["keygen", "encrypt"]);
    } finally {
      busy = false;
    }
  });
  byId("r-decrypt").addEventListener("action", async () => {
    if (busy) return;
    if (!entries.length) return setStatus("bad", `${svg("warning")}${T.real.encryptFirst}`);
    busy = true;
    try {
      const k = await getKeys();
      const plain = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, k.privateKey, entries[0].cipher);
      setStatus("ok", `${svg("key")}${esc(T.real.decrypted(dec.decode(plain)))}`);
      lightCode("pkc-real", "decrypt");
    } finally {
      busy = false;
    }
  });
}
