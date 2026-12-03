import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, label } from "../../kit/util";
import { copy } from "./copy";
import { hex, newKeys, open, privateFromRaw, rawPrivate, rawPublic, seal, sessionKey, sharedSecret, type Bytes } from "./tap";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string, d = 0) => `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms">${svg(ok ? "check" : "x")}${text}</div>`;

/* ---------- 01 Record it now, read it later ---------- */
{
  const root = byId("hn-flow");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const H = T.flow;
  const empty = new Uint8Array() as Bytes;
  // tape is everything the tap could copy off the wire. stolen is what the break hands over later.
  const state = { message: "", tape: { yourKey: empty, serverKey: empty, iv: empty, ciphertext: empty }, stolen: empty };
  const light = (tag: string | null) => {
    lightCode("hn-you", tag);
    lightCode("hn-tap", tag);
  };
  const input = () => panel.querySelector("input");
  const wire = () => `<div class="compare" style="margin-top:0">
      <div><span class="lab">${H.yourKey}</span><span class="val">${hex(state.tape.yourKey, 20)}</span></div>
      <div><span class="lab">${H.serverKey}</span><span class="val">${hex(state.tape.serverKey, 20)}</span></div>
      <div><span class="lab">${H.ciphertext}</span><span class="val hn-noise">${hex(state.tape.ciphertext, 20)}</span></div>
    </div>`;
  const taped = () => state.tape.yourKey.length + state.tape.serverKey.length + state.tape.iv.length + state.tape.ciphertext.length;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: H.start,
      button: H.send,
      validate() {
        const el = input()!;
        el.setCustomValidity(state.message.trim() ? "" : H.needText);
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("you");
        panel.innerHTML = `${label(H.yourLaptop)}
          <ui-field class="field"><ui-field-label>${H.message}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.message)}" placeholder="${H.placeholder}" maxlength="40" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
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
      pending: H.sending,
      caption: H.sent,
      button: H.keep,
      async enter(ctx) {
        light("send");
        flow.active("you");
        const [mine, theirs] = await ctx.run(Promise.all([newKeys(), newKeys()]));
        const yourKey = await ctx.run(rawPublic(mine.publicKey));
        const serverKey = await ctx.run(rawPublic(theirs.publicKey));
        const key = await ctx.run(sharedSecret(mine.privateKey, serverKey).then(sessionKey));
        const sealed = await ctx.run(seal(key, state.message.trim()));
        state.tape = { yourKey, serverKey, ...sealed };
        state.stolen = await ctx.run(rawPrivate(mine.privateKey));
        panel.innerHTML = `${label(H.onWire)}${wire()}`;
        await flow.move(ctx, "you", "tap", H.ciphertext, "token");
        flow.active("tap");
        await flow.move(ctx, "tap", "server", H.ciphertext, "token");
        flow.active("server");
        // The server's own half of the exchange, so the message it reads is really decrypted.
        const theirKey = await ctx.run(sharedSecret(theirs.privateKey, yourKey).then(sessionKey));
        const read = await ctx.run(open(theirKey, sealed.iv, sealed.ciphertext));
        panel.insertAdjacentHTML("beforeend", row(read === state.message.trim(), H.serverReads));
      },
    },
    {
      pending: H.storing,
      caption: H.stored,
      button: H.skip,
      async enter(ctx) {
        light("store");
        flow.active("tap");
        const p = pipe([{ k: H.wire, v: H.bytes(taped()) }, { op: H.storeOp, icon: "archive", dur: 1000, color: "var(--amber)" }, { k: H.archive, v: H.waiting }]);
        panel.innerHTML = `${label(H.tapLabel)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", row(true, H.noKey) + row(false, H.cheap, 320));
      },
    },
    {
      pending: H.passing,
      caption: H.broken,
      button: H.open,
      async enter(ctx) {
        light("break");
        flow.active("tap");
        const p = pipe([{ k: H.publicKey, v: hex(state.tape.yourKey, 8) }, { op: H.breakOp, icon: "zap", dur: 1800, color: "var(--red)" }, { k: H.privateKey, v: hex(state.stolen, 8), cls: "hn-leak" }]);
        panel.innerHTML = `${label(H.tapLabel)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<p class="note hn-note reveal">${svg("warning")}${H.handed}</p>`);
      },
    },
    {
      pending: H.opening,
      caption: H.opened,
      button: H.startOver,
      async enter(ctx) {
        light("open");
        flow.active("tap");
        // Only the tape and the 32 recovered bytes go in. Nothing from your laptop is reused.
        const theirs = await ctx.run(privateFromRaw(state.stolen));
        const key = await ctx.run(sharedSecret(theirs, state.tape.serverKey).then(sessionKey));
        const plain = await ctx.run(open(key, state.tape.iv, state.tape.ciphertext));
        const p = pipe([{ k: H.recording, v: hex(state.tape.ciphertext, 8), cls: "hn-noise" }, { op: "X25519 + AES", icon: "key", dur: 1200, color: "var(--red)" }, { k: H.plaintext, v: esc(plain), cls: "hn-leak" }]);
        panel.innerHTML = `${label(H.tapLabel)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", row(false, H.deleted) + row(false, H.closed, 320) + row(true, H.only, 640));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Is it already too late? ---------- */
{
  const track = byId("hn-track");
  const status = byId("hn-status");
  const W = T.window;
  const SPAN = 40;
  const years = { secret: 0, move: 0, brk: 0 };

  function paint() {
    const { secret, move, brk } = years;
    const expires = move + secret;
    const gap = Math.max(0, expires - brk);
    const pct = (n: number) => String((n / SPAN) * 100);
    track.style.setProperty("--move", String(move / SPAN));
    track.style.setProperty("--secret-from", pct(move));
    track.style.setProperty("--secret", String(secret / SPAN));
    track.style.setProperty("--gap-from", pct(expires - gap));
    track.style.setProperty("--gap", String(gap / SPAN));
    track.style.setProperty("--break", pct(brk));
    for (const k of ["secret", "move", "brk"] as const) byId(`hn-${k}-value`).textContent = W.years(years[k]);

    const set = (cls: string, html: string) => {
      status.className = `status ${cls}`;
      status.innerHTML = html;
    };
    if (!secret && !move && !brk) {
      set("", W.empty);
      lightCode("hn-rule", null);
    } else if (!secret) {
      set("", W.noSecret);
      lightCode("hn-rule", "sent");
    } else if (gap) {
      set("bad", `${svg("x")}${W.exposed(W.years(gap))}`);
      lightCode("hn-rule", ["expires", "exposed"]);
    } else {
      set("ok", `${svg("check")}${W.safe}`);
      lightCode("hn-rule", ["expires", "safe"]);
    }
  }

  for (const k of ["secret", "move", "brk"] as const) {
    byId(`hn-${k}`).addEventListener("valuechange", (e) => {
      years[k] = Number((e as CustomEvent<{ value: number }>).detail.value);
      paint();
    });
  }
  paint();
}
