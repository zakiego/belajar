import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import bcrypt from "bcryptjs";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { countUp, pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { HEADER, b64urlJson, headPayload, hmac, signJwt, tokenHtml, type Token } from "./crypto";

const OPS = {
  bcrypt: (dur = 1600, count = false): PipeNode => ({ op: count ? "0 rounds" : "bcrypt", icon: "lock", dur, color: "var(--amber)", count }),
  hmac: (dur = 1200): PipeNode => ({ op: "HMAC + secret", icon: "key", dur, color: "var(--t-s)" }),
};
const byId = (id: string) => document.getElementById(id)!;

/* ---------- 01 Login flow ---------- */
{
  const root = byId("flow-login");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const notes = {
    browser: flow.node("browser").querySelector("[data-note]")!,
    db: flow.node("db").querySelector("[data-note]")!,
  };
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
    state.password = (f.elements.namedItem("password") as HTMLInputElement).value;
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Write an email and a password, then log in",
      button: "Log in",
      validate: () => form()!.reportValidity(),
      enter() {
        flow.active("browser");
        panel.innerHTML = `${label("Login form")}
          <form class="form-stack" novalidate>
            <ui-field class="field"><ui-field-label>Email</ui-field-label><ui-input><input name="email" type="email" value="${esc(state.email)}" placeholder="you@example.com" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>
            <ui-field class="field"><ui-field-label>Password</ui-field-label><ui-input><input name="password" type="password" value="${esc(state.password)}" placeholder="Any password" autocomplete="off" required /></ui-input></ui-field>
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
      pending: "Sending…",
      caption: "Your email and password go to the server",
      button: "Check the password",
      async enter(ctx) {
        readForm();
        light("send");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>POST /login</b>`)}<pre class="json">${jsonHtml({ email: state.email, password: state.password })}</pre>`;
        if (state.hashFor !== state.password) {
          state.hashFor = state.password;
          state.hash = bcrypt.hash(state.password, 10);
        }
        await flow.move(ctx, "browser", "server", "email + password");
        flow.active("server");
      },
    },
    {
      pending: "Looking you up…",
      caption: "Same password and salt give the same hash, so it matches",
      button: "Sign a token",
      async enter(ctx) {
        light("check");
        flow.active(["server", "db"]);
        panel.innerHTML = `${label("Database")}<p class="mono" style="margin:0;color:var(--muted)">Finding ${esc(state.email)}…</p>`;
        await flow.move(ctx, "server", "db", "find user");
        const hash = await ctx.run(state.hash!);
        panel.innerHTML = `${label("Database row", `<a href="#bcrypt">How bcrypt works ↓</a>`)}<pre class="json">${jsonHtml({ id: "42", email: state.email, hash: short(hash, 30) })}</pre>`;
        await flow.move(ctx, "db", "server", "user + hash");
        flow.active("server");
        const p = pipe([{ k: "password", v: masked() }, OPS.bcrypt(1400), { k: "hash", v: short(hash.slice(29), 14) }]);
        panel.insertAdjacentHTML("beforeend", p.html);
        const ok = await ctx.run(bcrypt.compare(state.password, hash));
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}Matches the stored hash</div>`);
      },
    },
    {
      pending: "Signing…",
      caption: "The server signs a token with its secret key",
      button: "Send it back",
      async enter(ctx) {
        light("sign");
        flow.active("server");
        const now = Math.floor(Date.now() / 1000);
        state.payload = { sub: "42", email: state.email, iat: now, exp: now + 900 };
        const t = (state.token = await ctx.run(signJwt(state.payload)));
        const p = pipe([{ k: "header.payload", v: headPayload(t) }, OPS.hmac(1400), { k: "signature", v: t.s, cls: "s" }]);
        panel.innerHTML = `${label("Signing")}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label("Token")}<p class="token">${tokenHtml(t)}</p></div>`);
        await ctx.wait(600);
      },
    },
    {
      pending: "Sending the token…",
      caption: "The browser saves the token",
      button: "Ask for my profile",
      async enter(ctx) {
        const t = state.token!;
        light("store");
        flow.active("server");
        panel.innerHTML = `${label("Response")}<p class="token">${tokenHtml(t)}</p>`;
        await flow.move(ctx, "server", "browser", "token", "token");
        flow.active("browser");
        notes.browser.classList.add("on");
        panel.innerHTML = `${label("localStorage")}<pre class="json reveal">${jsonHtml({ token: short(`${t.h}.${t.p}`, 36) })}</pre>`;
      },
    },
    {
      pending: "Calling /me…",
      caption: "Every request now carries the token",
      button: "Check the signature",
      async enter(ctx) {
        light("request");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>GET /me</b>`)}<p class="mono" style="margin:0;word-break:break-all"><span style="color:var(--muted)">Authorization:</span> Bearer <span class="token" style="display:inline">${tokenHtml(state.token!)}</span></p>`;
        await flow.move(ctx, "browser", "server", "Bearer eyJ…", "token");
        flow.active("server");
      },
    },
    {
      pending: "Checking…",
      caption: "The server checks the signature. No database needed",
      button: "Send my data",
      async enter(ctx) {
        light("verify");
        flow.active("server");
        const t = state.token!;
        const expected = await ctx.run(hmac(`${t.h}.${t.p}`));
        const p = pipe([{ k: "header.payload", v: headPayload(t) }, OPS.hmac(1200), { k: "recomputed", v: expected, cls: "s" }]);
        panel.innerHTML = `${label("Verify")}${p.html}
          <div class="compare reveal" style="--d:${p.end}ms">
            <div><span class="lab">in token</span><span class="val sig">${t.s}</span></div>
            <div><span class="lab">recomputed</span><span class="val sig">${expected}</span></div>
          </div>`;
        await ctx.wait(p.end + 700);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}Same signature, and 15 min left</div>`);
      },
    },
    {
      pending: "Sending your data…",
      caption: "Valid token, so you get your data",
      button: "Start over",
      async enter(ctx) {
        light("data");
        flow.active("server");
        panel.innerHTML = `${label("Response", ` <span class="status ok">${svg("check")}200 OK</span>`)}<pre class="json">${jsonHtml(state.payload)}</pre>`;
        await flow.move(ctx, "server", "browser", "200 OK", "ok");
        flow.active("browser");
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      notes.browser.classList.toggle("on", i >= 5);
      notes.db.classList.toggle("on", i >= 6);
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
    panel.innerHTML = `<form novalidate><ui-field class="field"><ui-field-label>${labelText}</ui-field-label><ui-input><input name="${name}" type="text" value="${esc(state[name])}" placeholder="${placeholder}" maxlength="40" autocomplete="off" spellcheck="false" required /></ui-input></ui-field></form>`;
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
  const input = (text: string) => `${esc(short(text, 5))} + <span class="salt">salt</span>`;

  const steps: Step[] = [
    {
      caption: "Sign up: write a password",
      button: "Add a salt",
      validate: validateInput,
      enter() {
        light(null);
        inputStep("password", "Password", "Write any password");
      },
    },
    {
      pending: "Making a salt…",
      caption: "A random salt goes with it, so two people with the same password get different hashes",
      button: "Run bcrypt",
      async enter(ctx) {
        readInput("password");
        light("salt");
        state.salt = await ctx.run(bcrypt.genSalt(10));
        const p = pipe([{ k: "password", v: esc(state.password) }, { op: "random", icon: "dice", dur: 900, color: "var(--green)" }, { k: "salt", v: state.salt.slice(7), cls: "salt" }]);
        panel.innerHTML = `${label("Salt")}${p.html}`;
        await ctx.wait(p.end);
      },
    },
    {
      pending: "Hashing…",
      caption: "bcrypt mixes them 1,024 times. It's slow on purpose, so guessing is slow too",
      button: "Look inside the hash",
      async enter(ctx) {
        light("hash");
        const job = bcrypt.hash(state.password, state.salt);
        const p = pipe([{ k: "input", v: input(state.password) }, OPS.bcrypt(2200, true), { k: "hash", v: "…" }]);
        panel.innerHTML = `${label("bcrypt")}${p.html}`;
        const [, hash] = await Promise.all([countUp(ctx, panel, p.at[1], 2200, 1024, "rounds"), ctx.run(job)]);
        state.hash = hash;
        await ctx.wait(Math.max(0, p.end - p.at[1] - 2500));
        panel.querySelector(".pipe-box:last-child .v")!.textContent = short(hash.slice(29), 14);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label("Hash")}<p class="hash-str">${hashHtml(hash)}</p></div>`);
        await ctx.wait(600);
      },
    },
    {
      caption: "The database keeps only this string. The password itself is gone",
      button: "Log in",
      async enter(ctx) {
        light("store");
        const [a, c, s, x] = parse(state.hash);
        panel.innerHTML = `${label("Stored in the database")}<p class="hash-str">${hashHtml(state.hash)}</p>
          <div class="anatomy">
            <div class="reveal" style="--d:300ms"><i style="background:var(--muted)"></i><span><b>${a}</b>bcrypt version</span></div>
            <div class="reveal" style="--d:900ms"><i style="background:var(--amber)"></i><span><b>${c.slice(0, 2)}</b>cost: 2¹⁰ = 1,024 rounds</span></div>
            <div class="reveal" style="--d:1500ms"><i style="background:var(--green)"></i><span><b>${s.slice(0, 6)}…</b>the salt, kept in plain sight</span></div>
            <div class="reveal" style="--d:2100ms"><i style="background:var(--text)"></i><span><b>${x.slice(0, 6)}…</b>the hash. Can't be turned back into the password</span></div>
          </div>`;
        await ctx.wait(2400);
      },
    },
    {
      caption: "Log in: write the same password, or a wrong one",
      button: "Check it",
      validate: validateInput,
      enter() {
        light("login");
        inputStep("attempt", "Password", "Same or wrong password");
      },
    },
    {
      pending: "Hashing again…",
      caption: () => (state.ok ? "Same hash, so the password is right" : "Different hash, so the password is wrong"),
      button: "Start over",
      async enter(ctx) {
        readInput("attempt");
        light("rehash");
        const job = bcrypt.hash(state.attempt, state.hash.slice(0, 29));
        const p = pipe([{ k: "input", v: input(state.attempt) }, OPS.bcrypt(1800, true), { k: "new hash", v: "…" }]);
        panel.innerHTML = `${label("Hash the attempt with the stored salt")}${p.html}`;
        const [, again] = await Promise.all([countUp(ctx, panel, p.at[1], 1800, 1024, "rounds"), ctx.run(job)]);
        await ctx.wait(Math.max(0, p.end - p.at[1] - 2100));
        panel.querySelector(".pipe-box:last-child .v")!.textContent = short(again.slice(29), 14);
        state.ok = again === state.hash;
        light(["rehash", "equal"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">stored</span><span class="val">${state.hash.slice(29)}</span></div>
            <div><span class="lab">new</span><span class="val${state.ok ? "" : " bad"}">${again.slice(29)}</span></div>
          </div>`,
        );
        await ctx.wait(700);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${state.ok ? "ok" : "bad"} reveal">${svg(state.ok ? "check" : "x")}${state.ok ? "Match, you're in" : "No match, 401"}</div>`);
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
  const serverNote = flow.node("server").querySelector("[data-note]")!;
  const state = { role: "user", payload: {} as Record<string, unknown>, t: null as Token | null, forged: null as Token | null };
  const light = (tag: string | string[] | null) => lightCode("verify", tag);

  const tokenView = (payload: unknown, t: Token, changed: boolean) =>
    `<div class="panel-label">Your token</div><p class="token">${tokenHtml(t)}</p>
      <pre class="json" style="margin-top:12px">${jsonHtml(payload, changed ? "role" : null)}</pre>
      ${changed ? `<p class="note">Same old signature. You don't have the secret to make a new one</p>` : ""}`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Your token says role user. Write admin instead",
      button: "Send it to the server",
      validate() {
        const input = panel.querySelector("input")!;
        const ok = !!state.forged;
        input.setCustomValidity(ok ? "" : "Write a different role, like admin");
        input.reportValidity();
        return ok;
      },
      async enter(ctx) {
        light(null);
        flow.active("browser");
        state.payload = { sub: "42", name: "Ana", role: "user" };
        const t = (state.t = await ctx.run(signJwt(state.payload)));
        panel.innerHTML = `<ui-field class="field" style="margin-bottom:14px"><ui-field-label>Role</ui-field-label><ui-input><input value="${esc(state.role)}" maxlength="16" autocomplete="off" spellcheck="false" /></ui-input></ui-field><div data-tok></div>`;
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
      pending: "Checking…",
      caption: "The signatures don't match, so the server says no",
      button: "Start over",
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
        const p = pipe([{ k: "header.payload", v: headPayload(t) }, OPS.hmac(1200), { k: "recomputed", v: expected, cls: "s" }]);
        panel.innerHTML = `<div class="panel-label">Server check</div>${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">in token</span><span class="val sig">${t.s}</span></div>
            <div><span class="lab">recomputed</span><span class="val sig bad">${expected}</span></div>
          </div>`,
        );
        await ctx.wait(800);
        light(["compare", "reject"]);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}401 invalid signature</div>`);
        serverNote.textContent = "rejected";
        serverNote.className = "node-note bad on";
        await flow.move(ctx, "server", "browser", "401", "bad");
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      if (i === 0) serverNote.className = "node-note";
    },
  });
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
    clock.innerHTML = `${now} <small>min</small>`;
    track.style.setProperty("--p", `${Math.min(100, (expMin / MAX) * 100)}%`);
    payloadEl.innerHTML = jsonHtml({ sub: "42", iat: loginAt + issuedMin * 60, exp: loginAt + expMin * 60, now: loginAt + now * 60 }, expired ? "exp" : null);
    status.className = `status ${expired ? "bad" : "ok"}`;
    status.innerHTML = expired ? `${svg("x")}401 jwt expired` : `${svg("check")}200 OK, ${expMin - now} min left`;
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
