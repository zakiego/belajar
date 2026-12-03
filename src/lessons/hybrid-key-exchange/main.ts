import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import { concat, handshake, hex, kemDecapsulate, kemEncapsulate, kemKeys, open, rawPublic, same, seal, sessionBytes, x25519Keys, x25519Secret, type Bytes } from "./hybrid";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const empty = new Uint8Array() as Bytes;
const STAGGER = 320;
const row = (ok: boolean, text: string, d = 0) => `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms">${svg(ok ? "check" : "x")}${text}</div>`;
// Amber is the classical half, green the post-quantum half, everywhere in this lesson.
const X_COLOR = "var(--amber)";
const PQ_COLOR = "var(--green)";

/* ---------- 01 Two key exchanges, one key ---------- */
{
  const root = byId("hk-flow");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const K = T.flow;
  const s = {
    clientX: null as CryptoKeyPair | null,
    clientXKey: empty,
    kem: { publicKey: empty, secretKey: empty },
    serverXKey: empty,
    ciphertext: empty,
    server: { classic: empty, pq: empty },
    client: { classic: empty, pq: empty },
  };
  const light = (tag: string | null) => {
    lightCode("hk-client", tag);
    lightCode("hk-server", tag);
  };
  const size = (n: number) => `${formatNumber(n)} ${K.bytes}`;

  type Part = { name: string; cls: "hk-pq" | "hk-x"; bytes: Bytes };
  // The thin bar is to scale, so the size gap between the two halves is the first thing you see.
  const split = (parts: Part[]) =>
    `<div class="hk-scale reveal">${parts.map((p) => `<i class="${p.cls}" style="flex:${p.bytes.length}"></i>`).join("")}</div>
    <div class="hk-parts">${parts
      .map((p, i) => `<div class="reveal" style="--d:${(i + 1) * STAGGER}ms"><span class="lab ${p.cls}">${p.name}</span><span class="size">${size(p.bytes.length)}</span><span class="val">${hex(p.bytes, 10)}</span></div>`)
      .join("")}</div>`;
  const twoPipes = (a: PipeNode[], b: PipeNode[]) => {
    const first = pipe(a);
    const second = pipe(b, first.end);
    return { html: first.html + second.html, end: second.end };
  };

  const steps: Step[] = [
    {
      caption: K.start,
      button: K.makeKeys,
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label(T.page.browser)}<p class="mono" style="margin:0;color:var(--muted)">${K.noKeys}</p>`;
      },
    },
    {
      pending: K.making,
      caption: K.made,
      button: K.sendBoth,
      async enter(ctx) {
        light("keys");
        flow.active("browser");
        s.clientX = await ctx.run(x25519Keys());
        s.clientXKey = await ctx.run(rawPublic(s.clientX.publicKey));
        s.kem = kemKeys();
        const p = twoPipes(
          [{ k: K.alg, v: "X25519" }, { op: K.newKeys, icon: "key", dur: 900, color: X_COLOR }, { k: K.publicKey, v: size(s.clientXKey.length), cls: "hk-x" }],
          [{ k: K.alg, v: "ML-KEM-768" }, { op: K.newKeys, icon: "key", dur: 900, color: PQ_COLOR }, { k: K.publicKey, v: size(s.kem.publicKey.length), cls: "hk-pq" }],
        );
        panel.innerHTML = `${label(T.page.browser)}${p.html}`;
        await ctx.wait(p.end);
      },
    },
    {
      pending: K.sending,
      caption: () => K.share(formatNumber(s.kem.publicKey.length + s.clientXKey.length)),
      button: K.serverTurn,
      async enter(ctx) {
        light("send");
        flow.active("browser");
        const total = s.kem.publicKey.length + s.clientXKey.length;
        panel.innerHTML =
          label(K.browserShare, ` <b>${size(total)}</b>`) +
          split([
            { name: K.kemKey, cls: "hk-pq", bytes: s.kem.publicKey },
            { name: K.x25519Key, cls: "hk-x", bytes: s.clientXKey },
          ]);
        await flow.move(ctx, "browser", "server", size(total), "token");
        flow.active("server");
      },
    },
    {
      pending: K.encapsulating,
      caption: K.serverDone,
      button: K.reply,
      async enter(ctx) {
        light("server");
        flow.active("server");
        const serverX = await ctx.run(x25519Keys());
        s.serverXKey = await ctx.run(rawPublic(serverX.publicKey));
        s.server.classic = await ctx.run(x25519Secret(serverX.privateKey, s.clientXKey));
        const sealed = kemEncapsulate(s.kem.publicKey);
        s.ciphertext = sealed.ciphertext;
        s.server.pq = sealed.secret;
        const p = twoPipes(
          [{ k: K.browserKey, v: hex(s.clientXKey, 5) }, { op: "X25519", icon: "key", dur: 900, color: X_COLOR }, { k: K.secret, v: hex(s.server.classic, 5), cls: "hk-x" }],
          [{ k: K.browserKey, v: hex(s.kem.publicKey, 5) }, { op: K.encapsulate, icon: "lock", dur: 900, color: PQ_COLOR }, { k: K.secret, v: hex(s.server.pq, 5), cls: "hk-pq" }],
        );
        panel.innerHTML = `${label(T.page.server)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<p class="hk-aside reveal">${K.aside(formatNumber(s.ciphertext.length))}</p>`);
      },
    },
    {
      pending: K.sending,
      caption: () => K.replyCap(formatNumber(s.ciphertext.length + s.serverXKey.length)),
      button: K.browserTurn,
      async enter(ctx) {
        light("reply");
        flow.active("server");
        const total = s.ciphertext.length + s.serverXKey.length;
        panel.innerHTML =
          label(K.serverShare, ` <b>${size(total)}</b>`) +
          split([
            { name: K.kemCiphertext, cls: "hk-pq", bytes: s.ciphertext },
            { name: K.x25519Key, cls: "hk-x", bytes: s.serverXKey },
          ]);
        await flow.move(ctx, "server", "browser", size(total), "token");
        flow.active("browser");
      },
    },
    {
      pending: K.decapsulating,
      caption: K.browserDone,
      button: K.mix,
      async enter(ctx) {
        light("finish");
        flow.active("browser");
        s.client.classic = await ctx.run(x25519Secret(s.clientX!.privateKey, s.serverXKey));
        s.client.pq = kemDecapsulate(s.ciphertext, s.kem.secretKey);
        const p = twoPipes(
          [{ k: K.serverKey, v: hex(s.serverXKey, 5) }, { op: "X25519", icon: "key", dur: 900, color: X_COLOR }, { k: K.secret, v: hex(s.client.classic, 5), cls: "hk-x" }],
          [{ k: K.ciphertext, v: hex(s.ciphertext, 5) }, { op: K.decapsulate, icon: "key", dur: 900, color: PQ_COLOR }, { k: K.secret, v: hex(s.client.pq, 5), cls: "hk-pq" }],
        );
        panel.innerHTML = `${label(T.page.browser)}${p.html}`;
        await ctx.wait(p.end);
      },
    },
    {
      pending: K.mixing,
      caption: K.mixed,
      button: K.startOver,
      async enter(ctx) {
        light("mix");
        flow.active(["browser", "server"]);
        const [mine, theirs] = await ctx.run(Promise.all([sessionBytes(concat(s.client.pq, s.client.classic)), sessionBytes(concat(s.server.pq, s.server.classic))]));
        const parts = split([
          { name: K.pqSecret, cls: "hk-pq", bytes: s.client.pq },
          { name: K.xSecret, cls: "hk-x", bytes: s.client.classic },
        ]);
        const p = pipe([{ k: K.joined, v: size(s.client.pq.length + s.client.classic.length) }, { op: "HKDF", icon: "hash", dur: 1000, color: "var(--text-2)" }, { k: K.sessionKey, v: hex(mine, 6) }], 3 * STAGGER);
        panel.innerHTML = `${label(K.both)}${parts}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", row(same(mine, theirs), K.same) + row(true, K.either, STAGGER));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Break one half ---------- */
{
  const input = byId("hk-input") as HTMLInputElement;
  const notebook = byId("hk-notebook");
  const known = byId("hk-known");
  const pqField = byId("hk-pq-field");
  const status = byId("hk-status");
  const B = T.break;
  type Recording = { hybrid: boolean; text: string; classic: Bytes; pq: Bytes; iv: Bytes; ciphertext: Bytes };
  let hybrid = false;
  let rec: Recording | null = null;
  const broken = { x: false, pq: false };
  let busy = false;
  let seq = 0;

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };
  const line = (lab: string, val: string, cls = "") => `<div><span class="lab">${lab}</span><span class="val ${cls}">${val}</span></div>`;
  setStatus("", B.sendFirst);

  async function paint() {
    if (!rec) return;
    const g = ++seq;
    const r = rec;
    const pqKnown = !r.hybrid || broken.pq;
    const all = broken.x && pqKnown;
    // The attacker only gets a key when every secret behind it is known. Then the decryption is real.
    const key = all ? await sessionBytes(concat(r.pq, r.classic)) : null;
    const plain = key ? await open(key, r.iv, r.ciphertext) : "";
    if (g !== seq) return;

    pqField.hidden = !r.hybrid;
    known.innerHTML =
      line(B.xSecret, broken.x ? hex(r.classic, 14) : B.unknown, broken.x ? "bad" : "hk-dim") +
      line(B.pqSecret, !r.hybrid ? B.notUsed : broken.pq ? hex(r.pq, 14) : B.unknown, r.hybrid && broken.pq ? "bad" : "hk-dim") +
      line(B.sessionKey, key ? hex(key, 14) : B.cantDerive, key ? "bad" : "hk-dim") +
      line(B.message, key ? esc(plain) : hex(r.ciphertext, 14), key ? "bad" : "hk-dim");

    const tags = ["rec"];
    if (broken.x) tags.push("x");
    if (r.hybrid && broken.pq) tags.push("pq");
    if (key) tags.push("key", "read");
    lightCode("hk-attack", tags);

    if (key) setStatus("bad", `${svg("x")}${r.hybrid ? B.readBoth : B.readClassic}`);
    else if (!r.hybrid) setStatus("ok", `${svg("check")}${B.safeClassic}`);
    else if (broken.x || broken.pq) setStatus("ok", `${svg("check")}${B.half(broken.x ? "ML-KEM" : "X25519")}`);
    else setStatus("ok", `${svg("check")}${B.safeHybrid}`);
  }

  async function record() {
    if (busy) return;
    const text = input.value.trim();
    if (!text) {
      input.setCustomValidity(B.needText);
      input.reportValidity();
      return;
    }
    busy = true;
    try {
      if (!rec) setStatus("", B.recording);
      const mode = hybrid;
      const hs = await handshake(mode);
      const sealed = await seal(await sessionBytes(concat(hs.pq, hs.classic)), text);
      rec = { hybrid: mode, text, classic: hs.classic, pq: hs.pq, ...sealed };
      notebook.hidden = false;
      await paint();
      flash(known);
    } finally {
      busy = false;
    }
  }

  input.addEventListener("input", () => input.setCustomValidity(""));
  input.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    record();
  });
  byId("hk-send").addEventListener("action", record);

  const picked = (ev: Event) => (ev as CustomEvent<{ value: string | null }>).detail.value;
  byId("hk-mode").addEventListener("valuechange", (ev) => {
    hybrid = picked(ev) === "hybrid";
    // A recording belongs to one handshake, so a new key exchange means a new recording.
    if (rec) record();
  });
  byId("hk-x").addEventListener("valuechange", (ev) => {
    broken.x = picked(ev) === "broken";
    paint();
  });
  byId("hk-pq").addEventListener("valuechange", (ev) => {
    broken.pq = picked(ev) === "broken";
    paint();
  });
}
