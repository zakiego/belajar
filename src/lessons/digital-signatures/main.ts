import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label, short } from "../../kit/util";
import { diff, flipBit, hex, newKeys, rawPublic, sha256, sign, utf8, verify, type Bytes } from "./sign";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string, extra = "") => `<div class="check-row ${ok ? "ok" : "bad"}${extra}">${svg(ok ? "check" : "x")}${text}</div>`;
const OPS = {
  keygen: (): PipeNode => ({ op: T.flow.newKeyPair, icon: "key", dur: 1200, color: "var(--amber)" }),
  hash: (): PipeNode => ({ op: "SHA-256", icon: "hash", dur: 1000, color: "var(--amber)" }),
  sign: (): PipeNode => ({ op: T.flow.signOp, icon: "lock", dur: 1200, color: "var(--amber)" }),
  verify: (): PipeNode => ({ op: T.flow.verifyOp, icon: "shield", dur: 1200, color: "var(--green)" }),
};

/* ---------- 01 Sign, then verify ---------- */
{
  const root = byId("flow-sign");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { message: "", keys: null as CryptoKeyPair | null, pub: "", hash: new Uint8Array(), sig: new Uint8Array() as Bytes };
  const light = (tag: string | string[] | null) => {
    lightCode("ds-sign", tag);
    lightCode("ds-verify", tag);
  };
  const input = () => panel.querySelector("input");
  const ledger = (cls = "") => `<div class="ds-ledger ${cls}">
      <div><span class="lab">${T.flow.public}</span><span><b>${short(state.pub, 24)}</b> ${T.flow.anyone}</span></div>
      <div class="kept"><span class="lab">${T.flow.private}</span><span><b>••••••••••••</b> ${T.flow.stays}</span></div>
    </div>`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.flow.start,
      button: T.flow.makeKeys,
      enter() {
        light(null);
        flow.active("maya");
        state.keys = null;
        panel.innerHTML = `${label(T.flow.mayasLaptop)}<p class="mono" style="margin:0;color:var(--muted)">${T.flow.noKeys}</p>`;
      },
    },
    {
      pending: T.flow.making,
      caption: T.flow.madeKeys,
      button: T.flow.write,
      async enter(ctx) {
        light("keys");
        flow.active("maya");
        state.keys ??= await ctx.run(newKeys());
        state.pub = hex(await ctx.run(rawPublic(state.keys.publicKey)));
        const p = pipe([{ k: "ECDSA", v: "P-256" }, OPS.keygen(), { k: T.flow.keys, v: T.flow.publicPrivate }]);
        panel.innerHTML = `${label(T.flow.mayasLaptop)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", ledger("reveal"));
      },
    },
    {
      caption: T.flow.writeCaption,
      button: T.flow.hashIt,
      validate() {
        const el = input()!;
        el.setCustomValidity(state.message.trim() ? "" : T.flow.needText);
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("maya");
        panel.innerHTML = `${label(T.flow.mayasLaptop)}
          <ui-field class="field"><ui-field-label>${T.page.message}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.message)}" placeholder="${T.flow.placeholder}" maxlength="40" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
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
      pending: T.flow.hashing,
      caption: T.flow.fingerprint,
      button: T.flow.signIt,
      async enter(ctx) {
        light("hash");
        flow.active("maya");
        state.hash = await ctx.run(sha256(utf8(state.message.trim())));
        const p = pipe([{ k: T.flow.msg, v: esc(state.message.trim()) }, OPS.hash(), { k: T.flow.hash, v: hex(state.hash, 8), cls: "ds-hash" }]);
        panel.innerHTML = `${label(T.flow.mayasLaptop)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<pre class="ds-hex reveal" style="margin-top:16px">${hex(state.hash)}</pre>`);
      },
    },
    {
      pending: T.flow.signing,
      caption: T.flow.onlyPrivate,
      button: T.flow.sendBoth,
      async enter(ctx) {
        light("sign");
        flow.active("maya");
        state.sig = await ctx.run(sign(state.keys!.privateKey, utf8(state.message.trim())));
        const p = pipe([{ k: T.flow.hash, v: hex(state.hash, 8), cls: "ds-hash" }, OPS.sign(), { k: T.flow.sig, v: hex(state.sig, 8), cls: "ds-sig" }]);
        panel.innerHTML = `${label(T.flow.mayasLaptop)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.flow.sig, ` <b>${T.flow.sigBytes}</b>`)}<pre class="ds-hex ds-sig">${hex(state.sig)}</pre></div>`);
      },
    },
    {
      pending: T.flow.sending,
      caption: T.flow.travel,
      button: T.flow.verifyIt,
      async enter(ctx) {
        light("send");
        flow.active("maya");
        const wire = `${label(T.flow.arrived)}<div class="compare" style="margin-top:0">
            <div><span class="lab">${T.flow.msg}</span><span class="val">${esc(state.message.trim())}</span></div>
            <div><span class="lab">${T.flow.sig}</span><span class="val ds-sig">${hex(state.sig, 24)}</span></div>
          </div>`;
        panel.innerHTML = wire;
        await flow.move(ctx, "maya", "you", `${T.flow.msg} + ${T.flow.sig}`, "token");
        flow.active("you");
      },
    },
    {
      pending: T.flow.verifying,
      caption: T.flow.checks,
      button: T.flow.startOver,
      async enter(ctx) {
        light(["verify", "ok"]);
        flow.active("you");
        const ok = await ctx.run(verify(state.keys!.publicKey, state.sig, utf8(state.message.trim())));
        const p = pipe([{ k: `${T.flow.msg} + ${T.flow.sig}`, v: esc(state.message.trim()) }, OPS.verify(), { k: T.flow.valid, v: String(ok), cls: ok ? "ds-ok" : "ds-bad" }]);
        panel.innerHTML = `${label(T.page.you, ` <b>${short(state.pub, 18)}</b>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", row(ok, T.flow.sameMessage, " reveal") + row(ok, T.flow.herKey, " reveal") + row(true, T.flow.noSecret, " reveal"));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Change one byte ---------- */
{
  const input = byId("t-input") as HTMLInputElement;
  const edit = byId("t-edit") as HTMLInputElement;
  const signedEl = byId("t-signed");
  const sigEl = byId("t-sig");
  const arrive = byId("t-arrive");
  const bytesEl = byId("t-bytes");
  const status = byId("t-status");
  let keys: Promise<[CryptoKeyPair, CryptoKeyPair]> | undefined;
  let signed: { text: string; bytes: Bytes; sig: Bytes } | null = null;
  let flipAt: number | null = null;
  let useOther = false;
  let busy = false;
  let seq = 0;

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };
  const hexBytes = (bytes: Uint8Array, marks: number[]) =>
    [...bytes].map((b, i) => `<span${marks.includes(i) ? ' class="x"' : ""}>${b.toString(16).padStart(2, "0")}</span>`).join("");
  setStatus("", T.tamper.signFirst);

  async function paint(note?: string) {
    if (!signed) return;
    const g = ++seq;
    const [maya, other] = await keys!;
    const bytes = utf8(edit.value);
    const sig = flipAt === null ? signed.sig : flipBit(signed.sig, flipAt);
    const key = useOther ? other : maya;
    const changed = diff(signed.bytes, bytes);
    const pub = hex(await rawPublic(key.publicKey));
    const ok = await verify(key.publicKey, sig, bytes);
    if (g !== seq) return;

    sigEl.innerHTML = hexBytes(signed.sig, []);
    bytesEl.innerHTML = `
      <div><span class="lab">${T.tamper.msgBytes}</span><span class="val ds-bytes">${hexBytes(bytes, changed) || "&nbsp;"}</span></div>
      <div><span class="lab">${T.tamper.sigBytes}</span><span class="val ds-bytes ds-sig">${hexBytes(sig, flipAt === null ? [] : [flipAt])}</span></div>
      <div><span class="lab">${T.tamper.keyUsed}</span><span class="val${useOther ? " bad" : ""}">${short(pub, 30)}</span></div>`;

    let text: string;
    const tags = ["verify"];
    if (ok) {
      text = note ?? T.tamper.valid;
      tags.push("ok");
    } else {
      tags.push("bad");
      if (changed.length) {
        text = T.tamper.msgChanged(changed.length);
        tags.push("msg");
      } else if (flipAt !== null) {
        text = T.tamper.sigChanged;
        tags.push("sig");
      } else {
        text = T.tamper.wrongKey;
        tags.push("key");
      }
    }
    setStatus(ok ? "ok" : "bad", `${svg(ok ? "check" : "x")}${text}`);
    lightCode("ds-check", tags);
  }

  input.addEventListener("input", () => input.setCustomValidity(""));
  input.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    doSign();
  });
  byId("t-sign").addEventListener("action", doSign);

  async function doSign() {
    if (busy) return;
    const text = input.value.trim();
    if (!text) {
      input.setCustomValidity(T.tamper.needText);
      input.reportValidity();
      return;
    }
    busy = true;
    try {
      if (!keys) setStatus("", T.tamper.making);
      keys ??= Promise.all([newKeys(), newKeys()]);
      const [maya] = await keys;
      const bytes = utf8(text);
      const again = signed?.text === text;
      signed = { text, bytes, sig: await sign(maya.privateKey, bytes) };
      signedEl.textContent = `"${short(text, 28)}"`;
      edit.value = text;
      arrive.hidden = false;
      await paint(again ? T.tamper.resigned : undefined);
      flash(sigEl);
    } finally {
      busy = false;
    }
  }

  edit.addEventListener("input", () => {
    paint();
    flash(bytesEl);
  });
  byId("t-flip").addEventListener("valuechange", (ev) => {
    const on = (ev as CustomEvent<{ value: string | null }>).detail.value === "flip";
    flipAt = on ? Math.floor(Math.random() * 64) : null;
    paint();
  });
  byId("t-key").addEventListener("valuechange", (ev) => {
    useOther = (ev as CustomEvent<{ value: string | null }>).detail.value === "other";
    paint();
  });
}
