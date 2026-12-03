import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import bcrypt from "bcryptjs";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { together } from "../../kit/fx/core";
import { blendHash, blenderHtml, landStamp, nonceHtml, rollNonce, stampedHtml } from "../../kit/fx/crypto";
import { chipHtml } from "../../kit/fx/packet";
import { stamp, stampHtml } from "../../kit/fx/state";
import { charDiffHtml, countTo, scramble } from "../../kit/fx/text";
import { formatNumber, pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { HEADER, b64urlJson, hmac, signJwt, tokenHtml, type Token } from "./crypto";
import { copy } from "./copy";

const T = pick(copy);
const B = T.boxes;
const byId = (id: string) => document.getElementById(id)!;

// bcrypt is a blender all through the lesson: the input drops in, the blade spins, the hash settles out.
const blender = (rounds: boolean) => `<div class="jwt-blend">${blenderHtml(16)}${rounds ? `<span class="jwt-rounds" data-rounds>0 ${T.ops.rounds}</span>` : ""}</div>`;
async function blend(ctx: Ctx, scope: HTMLElement, input: string, hashed: string, ms: number) {
  const rounds = scope.querySelector<HTMLElement>("[data-rounds]");
  await together(blendHash(ctx, scope, input, hashed, ms), rounds ? countTo(ctx, rounds, 0, 1024, ms + 600, (n) => `${formatNumber(Math.round(n))} ${T.ops.rounds}`) : Promise.resolve());
}

// A check is always two values on top of each other: the second scrambles in, the characters that differ turn red,
// then a verdict lands. Signatures and hashes get the same treatment, so a mismatch looks the same everywhere.
const cut = (v: string) => (v.length > 22 ? `${v.slice(0, 22)}…` : v);
const checkHtml = (a: string, b: string) =>
  `<div class="jwt-check reveal"><div class="jwt-check-labs"><span>${a}</span><span>${b}</span></div><div data-vals></div>${stampHtml()}</div>`;
async function check(ctx: Ctx, scope: HTMLElement, a: string, b: string) {
  const vals = scope.querySelector<HTMLElement>(".jwt-check [data-vals]")!;
  vals.innerHTML = `<div class="fx-diffpair"><code>${esc(cut(a))}</code><code data-b></code></div>`;
  await scramble(ctx, vals.querySelector<HTMLElement>("[data-b]")!, cut(b), 900);
  vals.innerHTML = charDiffHtml(cut(a), cut(b));
  await stamp(ctx, scope.querySelector<HTMLElement>(".jwt-check")!, a === b);
  return a === b;
}

/* ---------- 01 Login flow ---------- */
{
  const root = byId("flow-login");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = {
    email: "",
    password: "",
    hash: null as Promise<string> | null,
    hashFor: null as string | null,
    token: null as Token | null,
    payload: null as Record<string, unknown> | null,
  };
  const light = (tag: string | null) => {
    lightCode("client1", tag);
    lightCode("server1", tag);
  };
  const masked = () => "•".repeat(Math.max(1, Math.min(state.password.length, 12)));
  const form = () => panel.querySelector("form");

  function readForm() {
    const f = form();
    if (!f) return;
    state.email = (f.elements.namedItem("email") as HTMLInputElement).value.trim();
    state.password = (f.elements.namedItem("secret") as HTMLInputElement).value;
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.login.write,
      button: T.login.logIn,
      validate: () => form()!.reportValidity(),
      enter() {
        flow.active("browser");
        panel.innerHTML = `
          <form class="form-stack" novalidate>
            <ui-field class="field"><ui-field-label>${T.login.email}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" name="email" type="email" value="${esc(state.email)}" placeholder="you@example.com" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>
            <ui-field class="field"><ui-field-label>${T.login.password}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" class="masked" name="secret" type="text" value="${esc(state.password)}" placeholder="${T.login.passwordPlaceholder}" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
          </form>`;
        const f = form()!;
        f.addEventListener("submit", (e) => e.preventDefault());
        f.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: T.login.sending,
      caption: T.login.goesToServer,
      button: T.login.checkPassword,
      async enter(ctx) {
        readForm();
        light("send");
        flow.active("browser");
        panel.innerHTML = `${label(T.login.request, ` <b>POST /login</b>`)}<pre class="json">${jsonHtml({ email: state.email, password: state.password })}</pre>`;
        if (state.hashFor !== state.password) {
          state.hashFor = state.password;
          state.hash = bcrypt.hash(state.password, 10);
        }
        await flow.move(ctx, "browser", "server", "email + password");
        flow.active("server");
      },
    },
    {
      pending: T.login.lookingUp,
      caption: T.login.sameHash,
      button: T.login.signToken,
      async enter(ctx) {
        light("check");
        flow.active(["server", "db"]);
        panel.innerHTML = `${label(T.login.database)}<p class="mono" style="margin:0;color:var(--muted)">${T.login.finding(esc(state.email))}</p>`;
        await flow.move(ctx, "server", "db", T.login.findUser);
        const hash = await ctx.run(state.hash!);
        panel.innerHTML = `${label(T.login.databaseRow, `<a href="#bcrypt">${T.login.howBcrypt}</a>`)}<pre class="json">${jsonHtml({ id: "42", email: state.email, hash: short(hash, 30) })}</pre>`;
        await flow.move(ctx, "db", "server", T.login.userHash);
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", blender(false));
        // bcrypt.compare re-hashes the password with the stored salt, which lands on these same digits when it matches.
        const [ok] = await Promise.all([ctx.run(bcrypt.compare(state.password, hash)), blend(ctx, panel, masked(), hash.slice(29), 1200)]);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${T.login.matches}</div>`);
      },
    },
    {
      pending: T.login.signing,
      caption: T.login.serverSigns,
      button: T.login.sendBack,
      async enter(ctx) {
        light("sign");
        flow.active("server");
        const now = Math.floor(Date.now() / 1000);
        state.payload = { sub: "42", email: state.email, iat: now, exp: now + 900 };
        const t = (state.token = await ctx.run(signJwt(state.payload)));
        // header.payload is written out, and the signature slot waits for the server's stamp.
        panel.innerHTML = `${label(T.login.signingLabel)}<div class="token"><span class="h">${t.h}</span><span class="dot">.</span><span class="p">${t.p}</span><span class="dot">.</span>${stampedHtml(`<span class="jwt-slot">${"·".repeat(12)}</span>`, T.ops.hmac, { icon: "key" })}</div>`;
        await ctx.wait(400);
        await landStamp(ctx, panel);
        const sealed = panel.querySelector<HTMLElement>(".fx-stamped")!;
        await ctx.animate(sealed, [{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: "forwards" });
        const sig = document.createElement("span");
        sig.className = "s";
        sealed.replaceWith(sig);
        await scramble(ctx, sig, t.s, 900);
      },
    },
    {
      pending: T.login.sendingToken,
      caption: T.login.browserSaves,
      button: T.login.askProfile,
      async enter(ctx) {
        const t = state.token!;
        light("store");
        flow.active("server");
        panel.innerHTML = `${label(T.login.response)}<p class="token">${tokenHtml(t)}</p>`;
        await flow.move(ctx, "server", "browser", "token", "token");
        flow.active("browser");
        panel.innerHTML = `${label("localStorage")}<pre class="json reveal">${jsonHtml({ token: short(`${t.h}.${t.p}`, 36) })}</pre>`;
      },
    },
    {
      pending: T.login.calling,
      caption: T.login.everyRequest,
      button: T.login.checkSignature,
      async enter(ctx) {
        light("request");
        flow.active("browser");
        panel.innerHTML = `${label(T.login.request, ` <b>GET /me</b>`)}<p class="mono" style="margin:0;word-break:break-all"><span style="color:var(--muted)">Authorization:</span> Bearer <span class="token" style="display:inline">${tokenHtml(state.token!)}</span></p>`;
        await flow.move(ctx, "browser", "server", "Bearer eyJ…", "token");
        flow.active("server");
      },
    },
    {
      pending: T.login.checking,
      caption: T.login.serverChecks,
      button: T.login.sendData,
      async enter(ctx) {
        light("verify");
        flow.active("server");
        const t = state.token!;
        const expected = await ctx.run(hmac(`${t.h}.${t.p}`));
        panel.innerHTML = `${label(T.login.verify)}<p class="token">${tokenHtml(t)}</p>${checkHtml(B.inToken, B.recomputed)}`;
        await ctx.wait(400);
        const ok = await check(ctx, panel, t.s, expected);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${T.login.sameSignature}</div>`);
      },
    },
    {
      pending: T.login.sendingData,
      caption: T.login.validToken,
      button: T.login.startOver,
      async enter(ctx) {
        light("data");
        flow.active("server");
        panel.innerHTML = `${label(T.login.response, ` <span class="status ok">${svg("check")}200 OK</span>`)}<pre class="json">${jsonHtml(state.payload)}</pre>`;
        await flow.move(ctx, "server", "browser", "200 OK", "ok");
        flow.active("browser");
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      flow.node("db").toggleAttribute("data-dim", i >= 6);
      if (i === 0) light(null);
    },
  });
  r.go(0);
}

/* ---------- 02 bcrypt ---------- */
{
  const root = byId("flow-bcrypt");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { password: "", attempt: "", salt: "", hash: "", ok: false };
  const light = (tag: string | string[] | null) => {
    lightCode("signup", tag);
    lightCode("compare", tag);
  };
  const parse = (h: string) => h.match(/^(\$2[abxy]\$)(\d\d\$)(.{22})(.{31})$/)!.slice(1);
  const hashHtml = (h: string) => {
    const [a, c, s, x] = parse(h);
    return `<span class="alg">${a}</span><span class="cost">${c}</span><span class="salt">${s}</span><span class="sum">${x}</span>`;
  };
  type Field = "password" | "attempt";

  let r: Runner;
  function inputStep(name: Field, labelText: string, placeholder: string) {
    panel.innerHTML = `<form novalidate><ui-field class="field"><ui-field-label>${labelText}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" name="${name}" type="text" value="${esc(state[name])}" placeholder="${placeholder}" maxlength="40" autocomplete="off" spellcheck="false" required /></ui-input></ui-field></form>`;
    panel.querySelector("form")!.addEventListener("submit", (e) => {
      e.preventDefault();
      r.advance();
    });
  }
  const readInput = (name: Field) => {
    const input = panel.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    if (input) state[name] = input.value;
  };
  const validateInput = () => panel.querySelector("form")!.reportValidity();
  // blendHash escapes it, so this stays plain text.
  const input = (text: string) => `${short(text, 8)} + ${B.salt}`;

  const steps: Step[] = [
    {
      caption: T.bcrypt.signUp,
      button: T.bcrypt.addSalt,
      validate: validateInput,
      enter() {
        light(null);
        inputStep("password", T.bcrypt.password, T.bcrypt.passwordPlaceholder);
      },
    },
    {
      pending: T.bcrypt.makingSalt,
      caption: T.bcrypt.randomSalt,
      button: T.bcrypt.runBcrypt,
      async enter(ctx) {
        readInput("password");
        light("salt");
        state.salt = await ctx.run(bcrypt.genSalt(10));
        panel.innerHTML = `${label(T.bcrypt.salt)}<div class="jwt-salt">${chipHtml(short(state.password, 16))}<span class="jwt-plus">+</span>${nonceHtml()}</div>`;
        await rollNonce(ctx, panel, state.salt.slice(7), 1100);
      },
    },
    {
      pending: T.bcrypt.hashing,
      caption: T.bcrypt.mixes,
      button: T.bcrypt.lookInside,
      async enter(ctx) {
        light("hash");
        state.hash = await ctx.run(bcrypt.hash(state.password, state.salt));
        panel.innerHTML = `${label("bcrypt")}${blender(true)}`;
        await blend(ctx, panel, input(state.password), state.hash.slice(29), 2200);
        const hash = state.hash;
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.bcrypt.hash)}<p class="hash-str">${hashHtml(hash)}</p></div>`);
        await ctx.wait(600);
      },
    },
    {
      caption: T.bcrypt.keepsOnly,
      button: T.bcrypt.logIn,
      async enter(ctx) {
        light("store");
        const [a, c, s, x] = parse(state.hash);
        panel.innerHTML = `${label(T.bcrypt.storedInDb)}<p class="hash-str">${hashHtml(state.hash)}</p>
          <div class="anatomy">
            <div class="reveal" style="--d:300ms"><i style="background:var(--muted)"></i><span><b>${a}</b>${T.bcrypt.version}</span></div>
            <div class="reveal" style="--d:900ms"><i style="background:var(--amber)"></i><span><b>${c.slice(0, 2)}</b>${T.bcrypt.cost}</span></div>
            <div class="reveal" style="--d:1500ms"><i style="background:var(--green)"></i><span><b>${s.slice(0, 6)}…</b>${T.bcrypt.saltPlain}</span></div>
            <div class="reveal" style="--d:2100ms"><i style="background:var(--text)"></i><span><b>${x.slice(0, 6)}…</b>${T.bcrypt.hashPart}</span></div>
          </div>`;
        await ctx.wait(2400);
      },
    },
    {
      caption: T.bcrypt.logInWrite,
      button: T.bcrypt.checkIt,
      validate: validateInput,
      enter() {
        light("login");
        inputStep("attempt", T.bcrypt.password, T.bcrypt.attemptPlaceholder);
      },
    },
    {
      pending: T.bcrypt.hashingAgain,
      caption: () => (state.ok ? T.bcrypt.right : T.bcrypt.wrong),
      button: T.bcrypt.startOver,
      async enter(ctx) {
        readInput("attempt");
        light("rehash");
        const again = await ctx.run(bcrypt.hash(state.attempt, state.hash.slice(0, 29)));
        panel.innerHTML = `${label(T.bcrypt.hashAttempt)}${blender(true)}`;
        await blend(ctx, panel, input(state.attempt), again.slice(29), 1800);
        light(["rehash", "equal"]);
        panel.insertAdjacentHTML("beforeend", checkHtml(B.stored, B.fresh));
        state.ok = await check(ctx, panel, state.hash.slice(29), again.slice(29));
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${state.ok ? "ok" : "bad"} reveal">${svg(state.ok ? "check" : "x")}${state.ok ? T.bcrypt.match : T.bcrypt.noMatch}</div>`);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 03 Inside the token ---------- */
{
  const nameInput = byId("name-input") as HTMLInputElement;
  const roleInput = byId("role-input");
  const out = byId("built-token");
  const parts = byId("parts");
  let role = "user";
  let prev: Token | null = null;
  let seq = 0;

  async function build(changedKey?: string) {
    const id = ++seq;
    const payload = { sub: "42", name: nameInput.value, role };
    const t = await signJwt(payload);
    if (id !== seq) return;
    out.innerHTML = tokenHtml(t);
    parts.querySelector('[data-part="h"] [data-json]')!.innerHTML = jsonHtml(HEADER);
    parts.querySelector('[data-part="p"] [data-json]')!.innerHTML = jsonHtml(payload, changedKey);
    parts.querySelector('[data-part="s"] [data-json]')!.textContent = t.s;
    if (prev) {
      const changed = (["h", "p", "s"] as const).filter((k) => t[k] !== prev![k]);
      changed.forEach((k) => flash(out.querySelector(`.${k}`)));
      lightCode("sign", changed.length ? [...changed, "t"] : null);
    }
    prev = t;
  }

  nameInput.addEventListener("input", () => build("name"));
  roleInput.addEventListener("valuechange", (e) => {
    role = (e as CustomEvent<{ value: string | null }>).detail.value ?? role;
    build("role");
  });

  const linkHover = (k: string, on: boolean) => {
    out.querySelector(`.${k}`)?.classList.toggle("hover", on);
    parts.querySelector(`[data-part="${k}"]`)!.classList.toggle("hover", on);
    if (on) lightCode("sign", [k]);
  };
  const partOf = (e: Event) => (e.target as Element).className?.match?.(/\b([hps])\b/)?.[1];
  out.addEventListener("pointerover", (e) => {
    const k = partOf(e);
    if (k) linkHover(k, true);
  });
  out.addEventListener("pointerout", (e) => {
    const k = partOf(e);
    if (k) linkHover(k, false);
  });
  parts.querySelectorAll<HTMLElement>("[data-part]").forEach((p) => {
    p.addEventListener("pointerenter", () => linkHover(p.dataset.part!, true));
    p.addEventListener("pointerleave", () => linkHover(p.dataset.part!, false));
  });
  build();
}

/* ---------- 04 Tamper ---------- */
{
  const root = byId("flow-tamper");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { role: "user", payload: {} as Record<string, unknown>, t: null as Token | null, forged: null as Token | null };
  const light = (tag: string | string[] | null) => lightCode("verify", tag);

  const tokenView = (payload: unknown, t: Token, changed: boolean) =>
    `<div class="panel-label">${T.tamper.yourToken}</div><p class="token">${tokenHtml(t)}</p>
      <pre class="json" style="margin-top:12px">${jsonHtml(payload, changed ? "role" : null)}</pre>
      ${changed ? `<p class="note">${T.tamper.sameOldSig}</p>` : ""}`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.tamper.write,
      button: T.tamper.send,
      validate() {
        const input = panel.querySelector("input")!;
        const ok = !!state.forged;
        input.setCustomValidity(ok ? "" : T.tamper.writeDifferent);
        input.reportValidity();
        return ok;
      },
      async enter(ctx) {
        light(null);
        flow.active("browser");
        state.payload = { sub: "42", name: "Ana", role: "user" };
        const t = (state.t = await ctx.run(signJwt(state.payload)));
        panel.innerHTML = `<ui-field class="field" style="margin-bottom:14px"><ui-field-label>${T.tamper.role}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" value="${esc(state.role)}" maxlength="16" autocomplete="off" spellcheck="false" /></ui-input></ui-field><div data-tok></div>`;
        const tok = panel.querySelector<HTMLElement>("[data-tok]")!;
        const input = panel.querySelector("input")!;
        const update = (animate: boolean) => {
          state.role = input.value.trim();
          const changed = state.role !== "" && state.role !== "user";
          const payload = { ...state.payload, role: state.role };
          state.forged = changed ? { ...t, p: b64urlJson(payload) } : null;
          tok.innerHTML = tokenView(payload, state.forged ?? t, changed);
          if (changed && animate) flash(tok.querySelector(".token .p"));
          input.setCustomValidity("");
        };
        input.addEventListener("input", () => update(true));
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") r.advance();
        });
        update(false);
      },
    },
    {
      pending: T.tamper.checking,
      caption: T.tamper.noMatch,
      button: T.tamper.startOver,
      async enter(ctx) {
        const t = state.forged!;
        flow.active("browser");
        panel.innerHTML = tokenView({ ...state.payload, role: state.role }, t, true);
        await flow.move(ctx, "browser", "server", `role: ${short(state.role, 12)}`, "token");
        flow.active("server");
        light("split");
        await ctx.wait(700);
        light("recompute");
        const expected = await ctx.run(hmac(`${t.h}.${t.p}`));
        panel.innerHTML = `<div class="panel-label">${T.tamper.serverCheck}</div><p class="token">${tokenHtml(t)}</p>${checkHtml(B.inToken, B.recomputed)}`;
        await ctx.wait(400);
        await check(ctx, panel, t.s, expected);
        light(["compare", "reject"]);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}401 invalid signature</div>`);
        await flow.move(ctx, "server", "browser", "401", "bad");
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 05 Expiry ---------- */
{
  const slider = byId("time-slider");
  const track = byId("exp-track");
  const clock = byId("clock-now");
  const payloadEl = byId("exp-payload");
  const status = byId("exp-status");
  const refreshWrap = byId("refresh-wrap");
  const MAX = 60;
  const TTL = 15;
  const loginAt = 1764590400;
  let issuedMin = 0;
  let now = 0;
  let wasExpired: boolean | null = null;

  function paint() {
    const expMin = issuedMin + TTL;
    const expired = now > expMin;
    clock.innerHTML = `${now} <small>${T.expiry.min}</small>`;
    track.style.setProperty("--p", `${Math.min(100, (expMin / MAX) * 100)}%`);
    payloadEl.innerHTML = jsonHtml({ sub: "42", iat: loginAt + issuedMin * 60, exp: loginAt + expMin * 60, now: loginAt + now * 60 }, expired ? "exp" : null);
    status.className = `status ${expired ? "bad" : "ok"}`;
    status.innerHTML = expired ? `${svg("x")}401 jwt expired` : `${svg("check")}200 OK, ${T.expiry.minLeft(expMin - now)}`;
    refreshWrap.hidden = !expired;
    if (expired !== wasExpired) {
      lightCode("exp-server", expired ? ["exp", "expired"] : ["exp", "valid"]);
      lightCode("exp-client", expired ? ["expired", "refresh"] : null);
      wasExpired = expired;
    }
  }

  slider.addEventListener("valuechange", (e) => {
    now = Number((e as CustomEvent<{ value: number }>).detail.value);
    if (now < issuedMin) {
      issuedMin = 0;
      wasExpired = null;
    }
    paint();
  });
  refreshWrap.addEventListener("action", () => {
    issuedMin = now;
    wasExpired = null;
    paint();
    slider.querySelector("input")?.focus();
  });
  paint();
}
