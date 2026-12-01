import "@ui-sdk/web/button";
import "@ui-sdk/web/checkbox";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { randomString, sha256 } from "./crypto";
import { API, APP, AUTH, CALLBACK, CLIENT_ID, ENDPOINTS, SCOPES } from "./scopes";

const byId = (id: string) => document.getElementById(id)!;
const SHA: PipeNode = { op: "SHA-256", icon: "hash", dur: 1100, color: "var(--amber)" };
const IGNORE = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" autocomplete="off" autocapitalize="off" spellcheck="false"`;
const row = (ok: boolean, text: string, extra = "") => `<div class="check-row ${ok ? "ok" : "bad"} ${extra}">${svg(ok ? "check" : "x")}${text}</div>`;

// The screen photos.test shows before it hands print.test a code
function consentHtml(scopes: string[], user?: string) {
  if (!scopes.length) return `<div class="consent empty"><p class="consent-who">Pick at least one scope</p></div>`;
  const items = SCOPES.filter((s) => scopes.includes(s.id))
    .map((s) => `<li>${svg(s.icon)}<span>${s.text}</span><code>${s.id}</code></li>`)
    .join("");
  return `<div class="consent">
    <p class="consent-who"><b>${APP}</b> wants to</p>
    <ul class="consent-list">${items}</ul>
    ${user ? `<p class="consent-foot">Signed in to ${AUTH} as ${esc(user)}</p>` : ""}
  </div>`;
}

/* ---------- 01 Authorization code flow ---------- */
{
  const root = byId("flow-oauth");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const SCOPE = "profile photos.read";
  const state = { user: "", password: "", state: "", code: "", token: "" };
  const light = (tags: string | string[] | null) => {
    lightCode("app", tags);
    lightCode("auth", tags);
  };
  const form = () => panel.querySelector("form");

  function readForm() {
    const f = form();
    if (!f) return;
    state.user = (f.elements.namedItem("user") as HTMLInputElement).value.trim();
    state.password = (f.elements.namedItem("secret") as HTMLInputElement).value;
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "print.test prints your photos. Log in with your Photos account",
      button: "Log in with Photos",
      enter() {
        flow.active("browser");
        panel.innerHTML = `${label("Browser", ` <b>https://${APP}</b>`)}
          <div class="site">
            <p class="site-name">${APP}</p>
            <p class="site-text">Order prints of your photos. No new password needed</p>
          </div>`;
      },
    },
    {
      pending: "Redirecting…",
      caption: "print.test sends you to Photos with its client_id, scope and a random state",
      button: "Go to Photos",
      async enter(ctx) {
        light("login");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>GET ${APP}/login</b>`)}`;
        await flow.move(ctx, "browser", "app", "GET /login");
        flow.active("app");
        state.state = randomString(12);
        panel.innerHTML = `${label("302 redirect to", ` <b>${AUTH}/authorize</b>`)}<pre class="json">${jsonHtml(
          { response_type: "code", client_id: CLIENT_ID, redirect_uri: CALLBACK, scope: SCOPE, state: state.state },
          "state",
        )}</pre>
          <p class="hint reveal">print.test saves the state in your session cookie</p>`;
        await flow.move(ctx, "app", "browser", "302 redirect");
        flow.active("browser");
      },
    },
    {
      pending: "Opening Photos…",
      caption: "Sign in on photos.test. print.test never sees this password",
      button: "Sign in",
      validate: () => form()!.reportValidity(),
      async enter(ctx) {
        light("authorize");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>GET ${AUTH}/authorize</b>`)}`;
        await flow.move(ctx, "browser", "auth", "GET /authorize");
        flow.active(["browser", "auth"]);
        panel.innerHTML = `${label("Sign in", ` <b>https://${AUTH}</b>`)}
          <form class="form-stack" novalidate>
            <ui-field class="field"><ui-field-label>Username</ui-field-label><ui-input><input ${IGNORE} name="user" type="text" value="${esc(state.user)}" placeholder="Any name" maxlength="20" required /></ui-input></ui-field>
            <ui-field class="field"><ui-field-label>Password</ui-field-label><ui-input><input ${IGNORE} class="masked" name="secret" type="text" value="${esc(state.password)}" placeholder="Any password" maxlength="24" required /></ui-input></ui-field>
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
      caption: "Photos asks if print.test may see your name and your photos",
      button: "Allow",
      enter() {
        readForm();
        light("consent");
        flow.active(["browser", "auth"]);
        panel.innerHTML = `${label("Consent", ` <b>https://${AUTH}</b>`)}${consentHtml(SCOPE.split(" "), state.user)}`;
      },
    },
    {
      pending: "Redirecting back…",
      caption: "You come back with a one-time code, and the state matches",
      button: "Trade the code",
      async enter(ctx) {
        light("allow");
        flow.active("auth");
        state.code = randomString(15);
        panel.innerHTML = `${label("302 redirect to", ` <b>${APP}/callback</b>`)}<pre class="json">${jsonHtml({ code: state.code, state: state.state }, "code")}</pre>`;
        await flow.move(ctx, "auth", "browser", "302 + code");
        flow.active("browser");
        await flow.move(ctx, "browser", "app", "code + state");
        flow.active("app");
        light(["allow", "code"]);
        panel.insertAdjacentHTML("beforeend", row(true, "The state matches the one in your session", "reveal"));
        await ctx.wait(600);
      },
    },
    {
      pending: "Trading the code…",
      caption: "print.test trades the code and its secret for a token, server to server",
      button: "Call the API",
      async enter(ctx) {
        light("token");
        flow.active("app");
        panel.innerHTML = `${label("Request", ` <b>POST ${AUTH}/token</b>`)}<pre class="json">${jsonHtml(
          { grant_type: "authorization_code", code: state.code, client_id: CLIENT_ID, client_secret: "••••••••••••" },
          "client_secret",
        )}</pre>`;
        await flow.move(ctx, "app", "auth", "code + secret");
        flow.active("auth");
        state.token = "at_" + randomString(18);
        panel.innerHTML = `${label("Response", ` <span class="status ok">${svg("check")}200 OK</span>`)}<pre class="json">${jsonHtml(
          { access_token: state.token, token_type: "Bearer", expires_in: 3600, scope: SCOPE },
          "access_token",
        )}</pre>`;
        await flow.move(ctx, "auth", "app", "access_token", "token");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(true, "The browser never saw the secret or the token", "reveal"));
        await ctx.wait(600);
      },
    },
    {
      pending: "Calling the API…",
      caption: "print.test can read your name and photos now, and nothing else",
      button: "Start over",
      async enter(ctx) {
        light("api");
        flow.active("app");
        panel.innerHTML = `${label("Request", ` <b>GET ${API}/me</b>`)}<p class="mono" style="margin:0;word-break:break-all"><span style="color:var(--muted)">Authorization:</span> Bearer <span style="color:var(--accent)">${state.token}</span></p>`;
        await flow.move(ctx, "app", "api", `Bearer ${short(state.token, 8)}`, "token");
        flow.active("api");
        panel.innerHTML = `${label("Response", ` <span class="status ok">${svg("check")}200 OK</span>`)}<pre class="json">${jsonHtml({ name: state.user, photos: 128 })}</pre>`;
        await flow.move(ctx, "api", "app", "200 OK", "ok");
        flow.active(["browser", "app"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="site reveal" style="margin-top:16px"><p class="site-name">Hi ${esc(state.user)}</p><p class="site-text">128 photos ready to print</p></div>`,
        );
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      flow.node("api").toggleAttribute("data-dim", i < 6);
      flow.node("browser").toggleAttribute("data-dim", i === 5);
      if (i === 0) light(null);
    },
  });
  r.go(0);
}

/* ---------- 02 Scopes ---------- */
{
  const group = byId("scope-input");
  const consent = byId("scope-consent");
  const scopeString = byId("scope-string");
  const list = byId("scope-endpoints");
  let picked: string[] = [];

  function paint(changed?: string) {
    consent.innerHTML = consentHtml(picked);
    scopeString.textContent = picked.length ? `scope: "${picked.join(" ")}"` : "";
    list.innerHTML = ENDPOINTS.map((e) => {
      const ok = picked.includes(e.scope);
      return `<div class="ep${ok ? " ok" : ""}${e.scope === changed ? " changed" : ""}">
        <span class="ep-m">${e.method}</span><span class="ep-p">${e.path}</span><span class="ep-s">${e.scope}</span>
        <span class="status ${ok ? "ok" : "bad"}">${svg(ok ? "check" : "x")}${ok ? "200" : "403"}</span>
      </div>`;
    }).join("");
    if (changed) flash(list.querySelector(".ep.changed"));
    if (!picked.length) return lightCode("api", null);
    const tags = ["check", ...SCOPES.filter((s) => picked.includes(s.id)).map((s) => s.tag), "allow"];
    if (picked.length < SCOPES.length) tags.push("deny");
    lightCode("api", tags);
  }

  group.addEventListener("valuechange", (e) => {
    const next = [...((e as CustomEvent<{ value: string[] }>).detail.value ?? [])];
    const changed = next.find((v) => !picked.includes(v)) ?? picked.find((v) => !next.includes(v));
    picked = SCOPES.map((s) => s.id).filter((id) => next.includes(id));
    paint(changed);
  });
  paint();
}

/* ---------- 03 PKCE ---------- */
{
  const root = byId("flow-pkce");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { verifier: "", challenge: "", code: "", guess: "", guessHash: "" };
  const light = (tags: string | string[] | null) => {
    lightCode("pkce-app", tags);
    lightCode("pkce-auth", tags);
  };
  const input = () => panel.querySelector("input");
  const guessed = () => state.guessHash === state.challenge;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "A phone app can't hide a client_secret. Anyone can unpack the app",
      button: "Make a verifier",
      enter() {
        light(null);
        flow.active("app");
        panel.innerHTML = `${label("Inside the phone app")}
          <div class="ledger">
            <div><span class="lab ok">client_id</span><span>print-app, public anyway</span></div>
            <div><span class="lab bad">secret</span><span>none. Anything shipped in the app leaks</span></div>
          </div>
          <p class="hint">So PKCE makes a new secret for every login instead</p>`;
      },
    },
    {
      pending: "Hashing…",
      caption: "The app keeps a random verifier and sends only its SHA-256 hash",
      button: "Send the challenge",
      async enter(ctx) {
        light(["verifier", "challenge"]);
        flow.active("app");
        state.verifier = randomString(32);
        state.challenge = await ctx.run(sha256(state.verifier));
        const p = pipe([{ k: "code_verifier", v: short(state.verifier, 14), cls: "secret" }, SHA, { k: "code_challenge", v: state.challenge }]);
        panel.innerHTML = `${label("Make a challenge")}${p.html}
          <div class="compare reveal" style="--d:${p.end}ms">
            <div><span class="lab">keeps</span><span class="val secret">${short(state.verifier, 14)}</span></div>
            <div><span class="lab">sends</span><span class="val">${state.challenge}</span></div>
          </div>`;
        await ctx.wait(p.end + 600);
      },
    },
    {
      pending: "Sending…",
      caption: "Photos keeps the challenge next to the code it hands out",
      button: "Send the code back",
      async enter(ctx) {
        light("send");
        flow.active("app");
        await flow.move(ctx, "app", "auth", "code_challenge");
        flow.active("auth");
        light("store");
        state.code = randomString(15);
        panel.innerHTML = `${label("Saved on photos.test")}<pre class="json reveal">${jsonHtml({ code: state.code, code_challenge: state.challenge, method: "S256" }, "code_challenge")}</pre>`;
        await ctx.wait(600);
      },
    },
    {
      pending: "Redirecting…",
      caption: "Another app grabbed the printapp:// link, so it has the code too",
      button: "Play the other app",
      async enter(ctx) {
        light("steal");
        flow.active("auth");
        panel.innerHTML = `${label("302 redirect to")}<p class="mono" style="margin:0;word-break:break-all">printapp://callback?code=<span style="color:var(--red)">${state.code}</span></p>`;
        await flow.move(ctx, "auth", "other", `code=${short(state.code, 8)}`, "bad");
        flow.active("other");
        panel.insertAdjacentHTML("beforeend", row(false, "The other app registered the same link", "reveal"));
        await ctx.wait(600);
      },
    },
    {
      caption: "You're the other app. Guess the verifier",
      button: "Trade the code",
      validate: () => input()!.reportValidity(),
      enter() {
        light("trade");
        flow.active("other");
        panel.innerHTML = `<form novalidate>
            <ui-field class="field"><ui-field-label>code_verifier</ui-field-label><ui-input><input ${IGNORE} name="guess" type="text" value="${esc(state.guess)}" placeholder="Any guess" maxlength="64" required /></ui-input></ui-field>
          </form>
          <div class="compare">
            <div><span class="lab">code</span><span class="val">${state.code}</span></div>
          </div>`;
        const el = input()!;
        el.addEventListener("input", () => (state.guess = el.value));
        panel.querySelector("form")!.addEventListener("submit", (e) => {
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: "Checking…",
      caption: () => (guessed() ? "That's the real verifier, which never leaves the real app" : "The hash doesn't match the challenge, so the stolen code is useless"),
      button: "Now the real app",
      async enter(ctx) {
        light("trade");
        flow.active("other");
        state.guessHash = await ctx.run(sha256(state.guess));
        await flow.move(ctx, "other", "auth", "code + guess", "bad");
        flow.active("auth");
        light("check");
        const p = pipe([{ k: "your guess", v: esc(short(state.guess, 14)) }, SHA, { k: "hash", v: state.guessHash }]);
        panel.innerHTML = `${label("photos.test checks")}${p.html}
          <div class="compare reveal" style="--d:${p.end}ms">
            <div><span class="lab">challenge</span><span class="val">${state.challenge}</span></div>
            <div><span class="lab">your hash</span><span class="val${guessed() ? "" : " bad"}">${state.guessHash}</span></div>
          </div>`;
        await ctx.wait(p.end + 700);
        if (guessed()) {
          light(["check", "issue"]);
          panel.insertAdjacentHTML("beforeend", row(true, "Match", "reveal"));
          return;
        }
        light(["check", "reject"]);
        panel.insertAdjacentHTML("beforeend", row(false, "400 invalid_grant", "reveal"));
        await flow.move(ctx, "auth", "other", "400", "bad");
        flow.active("other");
      },
    },
    {
      pending: "Trading the code…",
      caption: "The real app has the verifier, so it gets the token",
      button: "Start over",
      async enter(ctx) {
        light("trade");
        flow.active("app");
        await flow.move(ctx, "app", "auth", "code + verifier");
        flow.active("auth");
        light("check");
        const p = pipe([{ k: "code_verifier", v: short(state.verifier, 14), cls: "secret" }, SHA, { k: "hash", v: state.challenge }]);
        panel.innerHTML = `${label("photos.test checks")}${p.html}
          <div class="compare reveal" style="--d:${p.end}ms">
            <div><span class="lab">challenge</span><span class="val">${state.challenge}</span></div>
            <div><span class="lab">hash</span><span class="val">${state.challenge}</span></div>
          </div>`;
        await ctx.wait(p.end + 700);
        light(["check", "issue"]);
        panel.insertAdjacentHTML("beforeend", row(true, "Same hash, so this is the app that started the login", "reveal"));
        await flow.move(ctx, "auth", "app", "access_token", "token");
        flow.active("app");
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      flow.node("other").toggleAttribute("data-dim", i < 3 || i === 6);
    },
  });
  r.go(0);
}

/* ---------- 04 State check ---------- */
{
  type Source = "real" | "forged" | "missing";
  const picker = byId("cb-input");
  const url = byId("cb-url");
  const owner = byId("cb-owner");
  const saved = byId("cb-saved");
  const urlState = byId("cb-state");
  const checks = byId("cb-checks");
  const mine = { code: randomString(15), state: randomString(12) };
  const theirs = { code: randomString(15), state: randomString(12) };
  let source: Source = "real";
  let first = true;

  function paint() {
    const cb = source === "real" ? mine : { code: theirs.code, state: source === "forged" ? theirs.state : "" };
    const ok = cb.state === mine.state;
    const forgedCode = cb.code !== mine.code;
    url.innerHTML =
      `<span class="muted">https://${APP}/callback</span>?code=<span class="${forgedCode ? "bad" : ""}">${cb.code}</span>` +
      (cb.state ? `&amp;state=<span class="${ok ? "" : "bad"}">${cb.state}</span>` : "");
    owner.textContent = forgedCode ? "the attacker's account" : "your account";
    owner.classList.toggle("bad", forgedCode);
    saved.textContent = mine.state;
    urlState.textContent = cb.state || "none";
    urlState.classList.toggle("bad", !ok);
    checks.innerHTML = ok
      ? row(true, "The state matches your session") + row(true, "Logged in to your own account")
      : row(false, cb.state ? "The state isn't the one in your session" : "No state in the URL") + row(false, "400, and the attacker's code is never used");
    if (!first) flash(url);
    first = false;
    lightCode("callback", ok ? ["read", "check", "ok"] : ["read", "check", "reject"]);
  }

  picker.addEventListener("valuechange", (e) => {
    source = ((e as CustomEvent<{ value: string | null }>).detail.value ?? source) as Source;
    paint();
  });
  paint();
}
