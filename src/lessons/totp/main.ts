import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label, short } from "../../kit/util";
import {
  RFC_EXPECTED,
  RFC_SECRET,
  STEP,
  base32Decode,
  base32Encode,
  counterBytes,
  hex,
  otpauth,
  randomSecret,
  stepOf,
  totpAt,
  type Bytes,
} from "./totp";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string, extra = "") => `<div class="check-row ${ok ? "ok" : "bad"}${extra}">${svg(ok ? "check" : "x")}${text}</div>`;
const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
const h2 = (b: number) => b.toString(16).padStart(2, "0");

/* ---------- 01 From a shared secret to six digits ---------- */
{
  const root = byId("flow-totp");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { secret: new Uint8Array() as Bytes, b32: "", now: 0, step: 0, mac: new Uint8Array(), offset: 0, bin: 0, code: "" };
  const light = (tag: string | string[] | null) => {
    lightCode("totp-code", tag);
    lightCode("totp-server", tag);
  };
  // The 20 HMAC bytes, with the last byte and the 4 picked bytes marked once truncation starts.
  const grid = (mark: boolean) =>
    `<div class="totp-bytes">${[...state.mac]
      .map((b, i) => {
        const cls = !mark ? "" : i === 19 ? "last" : i >= state.offset && i < state.offset + 4 ? "pick" : "";
        return `<span class="${cls}"><small>${i}</small>${h2(b)}</span>`;
      })
      .join("")}</div>`;

  const steps: Step[] = [
    {
      caption: T.flow.start,
      button: T.flow.makeSecret,
      enter() {
        light(null);
        flow.active("server");
        panel.innerHTML = `${label(T.flow.settings, ` <b>shop.test</b>`)}<p class="mono" style="margin:0;color:var(--muted)">${T.flow.off}</p>`;
      },
    },
    {
      pending: T.flow.making,
      caption: T.flow.scanned,
      button: T.flow.readClock,
      async enter(ctx) {
        light("secret");
        flow.active("server");
        state.secret = randomSecret();
        state.b32 = base32Encode(state.secret);
        const uri = esc(otpauth(state.b32, "ana", "shop")).replace(state.b32, `<span class="hl">${state.b32}</span>`);
        panel.innerHTML = `${label(T.flow.random, ` <b>${short(hex(state.secret), 23)}</b>`)}<pre class="totp-wire">${uri}</pre>`;
        await flow.move(ctx, "server", "phone", T.flow.qr, "token");
        flow.active(["phone", "server"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal" style="margin-top:16px">
            <div><span class="lab">${T.page.phone}</span><span class="val">${short(state.b32, 12)} <span class="totp-dim">${T.flow.savedPhone}</span></span></div>
            <div><span class="lab">${T.page.server}</span><span class="val">${short(state.b32, 12)} <span class="totp-dim">${T.flow.savedServer}</span></span></div>
          </div>`,
        );
      },
    },
    {
      pending: T.flow.reading,
      caption: T.flow.clock,
      button: T.flow.runHmac,
      async enter(ctx) {
        light("clock");
        flow.active(["phone", "server"]);
        state.now = Math.floor(Date.now() / 1000);
        state.step = stepOf(state.now);
        panel.innerHTML = `${label(T.flow.unix, ` <b>${T.flow.frozen}</b>`)}<div class="compare" style="margin-top:0">
            <div class="reveal"><span class="lab">${T.flow.unix}</span><span class="val">${state.now}</span></div>
            <div class="reveal" style="--d:300ms"><span class="lab">${T.flow.divided}</span><span class="val">${(state.now / STEP).toFixed(2)}</span></div>
            <div class="reveal" style="--d:600ms"><span class="lab">${T.flow.stepT}</span><span class="val totp-hl">${state.step}</span></div>
            <div class="reveal" style="--d:900ms"><span class="lab">${T.flow.asBytes}</span><span class="val">${hex(counterBytes(state.step))}</span></div>
          </div>
          <p class="totp-dim reveal" style="--d:1200ms;margin:14px 0 0;font-size:13px">${T.flow.left(STEP - (state.now % STEP))}</p>`;
        await ctx.wait(1400);
      },
    },
    {
      pending: T.flow.hashing,
      caption: T.flow.mixed,
      button: T.flow.truncate,
      async enter(ctx) {
        light("hmac");
        flow.active(["phone", "server"]);
        const r = await ctx.run(totpAt(state.secret, state.step));
        Object.assign(state, { mac: r.mac, offset: r.offset, bin: r.bin, code: r.code });
        const p = pipe([
          { k: T.flow.secretT, v: `${state.b32.slice(0, 6)}… + ${state.step}` },
          { op: "HMAC-SHA1", icon: "hash", dur: 1200, color: "var(--amber)" },
          { k: T.flow.mac, v: hex(state.mac).slice(0, 17) + "…" },
        ]);
        panel.innerHTML = `${label(T.page.phone)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${grid(false)}</div>`);
      },
    },
    {
      pending: T.flow.reading4,
      caption: T.flow.truncated,
      button: T.flow.logIn,
      async enter(ctx) {
        light("truncate");
        flow.active("phone");
        const picked = [...state.mac.slice(state.offset, state.offset + 4)].map(h2).join("");
        const mod = String(state.bin % 1e6).padStart(6, "0");
        panel.innerHTML = `${label(T.page.phone)}${grid(true)}
          <div class="totp-steps">
            <p class="reveal" style="--d:200ms"><span class="totp-last">●</span>${T.flow.lastByte(h2(state.mac[19]), state.offset)}</p>
            <p class="reveal" style="--d:900ms"><span class="totp-pick">●</span>${T.flow.fourBytes(state.offset, picked, formatNumber(state.bin))}</p>
            <p class="reveal" style="--d:1600ms"><span class="totp-dot">●</span>${T.flow.mod(formatNumber(state.bin), mod)}</p>
          </div>
          <div class="totp-big reveal" style="--d:2200ms">${spaced(state.code)}</div>`;
        await ctx.wait(2600);
      },
    },
    {
      pending: T.flow.sending,
      caption: T.flow.match,
      button: T.flow.startOver,
      async enter(ctx) {
        light(["check", "match"]);
        flow.active("phone");
        panel.innerHTML = `${label(T.page.phone)}<div class="totp-big">${spaced(state.code)}</div>`;
        await flow.move(ctx, "phone", "server", state.code, "token");
        flow.active("server");
        const near = await ctx.run(Promise.all([-1, 0, 1].map((d) => totpAt(state.secret, state.step + d))));
        const names = [T.flow.previous, T.flow.current, T.flow.next];
        panel.innerHTML = `${label(T.flow.serverComputes)}<div class="compare" style="margin-top:0">${near
          .map((n, i) => `<div class="reveal" style="--d:${i * 200}ms"><span class="lab">${names[i]}</span><span class="val ${n.code === state.code ? "totp-ok" : "totp-dim"}">${spaced(n.code)}</span></div>`)
          .join("")}</div>`;
        await ctx.wait(800);
        panel.insertAdjacentHTML("beforeend", row(true, T.flow.matches, " reveal") + row(true, T.flow.window, " reveal"));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Your own authenticator ---------- */
{
  const input = byId("l-secret") as HTMLInputElement;
  const codeEl = byId("l-code");
  const bar = byId("l-bar");
  const meta = byId("l-meta");
  const windowEl = byId("l-window");
  const status = byId("l-status");
  const skewNow = byId("l-skew-now");
  let secret: Bytes | null = null;
  let skew = 0;
  let lastStep = -Infinity;
  let timer = 0;
  let seq = 0;
  let cache = new Map<number, string>();
  const names: Record<string, string> = { "-1": T.flow.previous, "0": T.flow.current, "1": T.flow.next };

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };
  const codeAt = async (step: number) => {
    let c = cache.get(step);
    if (!c) {
      c = (await totpAt(secret!, step)).code;
      cache.set(step, c);
    }
    return c;
  };
  const clockOf = (unix: number) => new Date(unix * 1000).toTimeString().slice(0, 8);

  function empty() {
    codeEl.textContent = "··· ···";
    codeEl.classList.add("off");
    bar.style.transform = "scaleX(0)";
    meta.textContent = "";
    windowEl.innerHTML = [-1, 0, 1].map((d) => `<div><span class="lab">${names[d]}</span><span class="val totp-dim">··· ···</span></div>`).join("");
  }

  async function paint() {
    if (!secret) return;
    const g = ++seq;
    const now = Date.now() / 1000;
    const phoneNow = now + skew;
    const phoneStep = stepOf(phoneNow);
    const serverStep = stepOf(now);
    const code = await codeAt(phoneStep);
    const near = await Promise.all([-1, 0, 1].map((d) => codeAt(serverStep + d)));
    if (g !== seq) return;
    const left = STEP - Math.floor(phoneNow % STEP);
    codeEl.textContent = spaced(code);
    codeEl.classList.remove("off");
    bar.style.transform = `scaleX(${left / STEP})`;
    meta.innerHTML = `${T.live.step(phoneStep)} · ${T.live.phoneClock} ${clockOf(phoneNow)} · ${T.live.secondsLeft(left)}${
      secret.length < 16 ? `<br><span class="totp-warn">${T.live.shortSecret(secret.length)}</span>` : ""
    }`;
    windowEl.innerHTML =
      near
        .map((c, i) => {
          const step = serverStep + i - 1;
          const used = step <= lastStep;
          const cls = c === code ? (used ? "totp-used" : "totp-ok") : "totp-dim";
          return `<div><span class="lab">${names[i - 1]}</span><span class="val ${cls}">${spaced(c)}${used ? ` <small>${T.live.used}</small>` : ""}</span></div>`;
        })
        .join("") + `<p class="totp-dim totp-clock">${T.live.serverClock} ${clockOf(now)}</p>`;
  }

  function setSecret() {
    const value = input.value.trim();
    const bytes = value ? base32Decode(value) : null;
    cache = new Map();
    lastStep = -Infinity;
    lightCode("totp-check", null);
    if (!value || !bytes || !bytes.length) {
      secret = null;
      clearInterval(timer);
      timer = 0;
      empty();
      setStatus(value ? "bad" : "", value ? `${svg("warning")}${T.live.badSecret}` : T.live.needSecret);
      return;
    }
    secret = bytes;
    setStatus("", "");
    paint();
    if (!timer) timer = window.setInterval(paint, 1000);
  }

  async function logIn() {
    if (!secret) {
      setStatus(input.value.trim() ? "bad" : "", input.value.trim() ? `${svg("warning")}${T.live.badSecret}` : T.live.needSecret);
      return;
    }
    const now = Date.now() / 1000;
    const phoneStep = stepOf(now + skew);
    const serverStep = stepOf(now);
    const code = await codeAt(phoneStep);
    // The server's loop: one step either side, skipping steps already used.
    let matched: number | null = null;
    let skippedUsed = false;
    for (const step of [serverStep - 1, serverStep, serverStep + 1]) {
      if ((await codeAt(step)) !== code) continue;
      if (step <= lastStep) {
        skippedUsed = true;
        continue;
      }
      matched = step;
      break;
    }
    if (matched !== null) {
      lastStep = matched;
      setStatus("ok", `${svg("check")}${T.live.accepted(T.live.when[String(matched - serverStep)])}`);
      lightCode("totp-check", ["check", "match"]);
    } else if (skippedUsed) {
      setStatus("bad", `${svg("x")}${T.live.replay}`);
      lightCode("totp-check", ["check", "used", "reject"]);
    } else {
      setStatus("bad", `${svg("x")}${T.live.tooFar(Math.abs(phoneStep - serverStep))}`);
      lightCode("totp-check", ["check", "reject"]);
    }
    await paint();
    flash(windowEl);
  }

  input.addEventListener("input", setSecret);
  byId("l-random").addEventListener("action", () => {
    input.value = base32Encode(randomSecret());
    setSecret();
    flash(codeEl);
  });
  byId("l-skew").addEventListener("valuechange", (ev) => {
    skew = Number((ev as CustomEvent<{ value: number }>).detail.value);
    skewNow.textContent = `${skew > 0 ? "+" : ""}${skew} s`;
    paint();
  });
  byId("l-login").addEventListener("action", logIn);
  empty();
  setStatus("", T.live.needSecret);

  const rfc = byId("l-rfc");
  totpAt(RFC_SECRET, stepOf(59)).then((r) => {
    const ok = r.code === RFC_EXPECTED;
    rfc.innerHTML = `<span class="${ok ? "totp-ok" : "totp-bad"}">${r.code}</span> ${svg(ok ? "check" : "x")}`;
  });
}
