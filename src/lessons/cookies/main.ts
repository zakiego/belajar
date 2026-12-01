import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pipe } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";

const HOST = "shop.test";
const byId = (id: string) => document.getElementById(id)!;
const dots = (n: number) => "•".repeat(Math.max(1, Math.min(n, 12)));

// A session id: 18 random bytes as base64url, so 24 characters nobody can guess.
function newSid() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}
const sidHtml = (sid: string, n = 24) => `<span class="sid">${esc(short(sid, n))}</span>`;

/* ---------- 01 Log in and get a session cookie ---------- */
{
  const root = byId("flow-session");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { email: "", password: "", sid: "" };
  const light = (tag: string | null) => {
    lightCode("client", tag);
    lightCode("server", tag);
  };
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
      caption: "Write an email and a password, then log in",
      button: "Log in",
      validate: () => form()!.reportValidity(),
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `
          <form class="form-stack" novalidate>
            <ui-field class="field"><ui-field-label>Email</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" name="email" type="email" value="${esc(state.email)}" placeholder="you@example.com" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>
            <ui-field class="field"><ui-field-label>Password</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" class="masked" name="secret" type="text" value="${esc(state.password)}" placeholder="Any password" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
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
      button: "Make a session",
      async enter(ctx) {
        readForm();
        light("send");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>POST /login</b>`)}<pre class="json">${jsonHtml({ email: state.email, password: dots(state.password.length) })}</pre>`;
        await flow.move(ctx, "browser", "server", "email + password");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}Password checks out. This is user 42</div>`);
      },
    },
    {
      pending: "Making a session…",
      caption: "The server picks a random id and saves whose it is",
      button: "Send the cookie",
      async enter(ctx) {
        light("session");
        flow.active("server");
        state.sid = newSid();
        const p = pipe([{ k: "user", v: "42" }, { op: "random", icon: "dice", dur: 900, color: "var(--amber)" }, { k: "session id", v: esc(state.sid), cls: "sid" }]);
        panel.innerHTML = `${label("New session")}${p.html}`;
        await ctx.wait(p.end + 200);
        await flow.move(ctx, "server", "store", `save ${short(state.sid, 6)}`);
        flow.active("store");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${label("Session store")}<pre class="json">${jsonHtml({ [state.sid]: { userId: "42", email: state.email, expires: "in 1 hour" } })}</pre></div>`,
        );
      },
    },
    {
      pending: "Sending the cookie…",
      caption: "Set-Cookie tells the browser to keep the id",
      button: "Open my account",
      async enter(ctx) {
        light("cookie");
        flow.active("server");
        panel.innerHTML = `${label("Response", ` <b>200 OK</b>`)}<pre class="http"><span class="k">Set-Cookie:</span> sid=${sidHtml(state.sid)}; Path=/; HttpOnly; Secure</pre>`;
        await flow.move(ctx, "server", "browser", "Set-Cookie: sid", "token");
        flow.active("browser");
        panel.innerHTML = `${label("Cookie jar", ` <b>${HOST}</b>`)}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">name</span><span class="val">sid</span></div>
            <div><span class="lab">value</span><span class="val">${sidHtml(state.sid)}</span></div>
            <div><span class="lab">flags</span><span class="val">HttpOnly, Secure</span></div>
          </div>
          <div class="check-row ok reveal">${svg("lock")}HttpOnly, so page scripts can't read it</div>`;
      },
    },
    {
      pending: "Opening /account…",
      caption: "The browser adds the cookie by itself. Your code never touched it",
      button: "Look up the session",
      async enter(ctx) {
        light("request");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>GET /account</b>`)}<pre class="http"><span class="k">Host:</span> ${HOST}\n<span class="k">Cookie:</span> sid=${sidHtml(state.sid)}</pre>`;
        await flow.move(ctx, "browser", "server", `Cookie: sid=${short(state.sid, 6)}`, "token");
        flow.active("server");
      },
    },
    {
      pending: "Looking it up…",
      caption: "The id is in the store, so the server knows it's you",
      button: "Send my page",
      async enter(ctx) {
        light("lookup");
        flow.active(["server", "store"]);
        panel.innerHTML = `${label("Session store")}<p class="mono" style="margin:0">get(${sidHtml(state.sid, 10)})</p>`;
        await flow.move(ctx, "server", "store", `get ${short(state.sid, 6)}`);
        await flow.move(ctx, "store", "server", "user 42", "ok");
        flow.active("server");
        panel.innerHTML = `${label("Session found")}<pre class="json">${jsonHtml({ userId: "42", email: state.email })}</pre>
          <div class="check-row ok reveal">${svg("check")}A real session, so this is user 42</div>`;
      },
    },
    {
      pending: "Sending your page…",
      caption: "Every request from now on works the same way",
      button: "Start over",
      async enter(ctx) {
        light("data");
        flow.active("server");
        panel.innerHTML = `${label("Response", ` <span class="status ok">${svg("check")}200 OK</span>`)}<pre class="json">${jsonHtml({ id: "42", email: state.email, orders: 3 })}</pre>`;
        await flow.move(ctx, "server", "browser", "200 OK", "ok");
        flow.active("browser");
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      flow.node("store").toggleAttribute("data-dim", i < 2);
    },
  });
  r.go(0);
}

/* ---------- 02 Cookie attributes ---------- */
{
  type SameSite = "strict" | "lax" | "none";
  type Attrs = { httponly: boolean; secure: boolean; samesite: SameSite; path: string; domain: string; maxage: string };
  type Req = { scheme: "http" | "https"; host: string; path: string; cross?: boolean; link?: boolean };
  type Key = keyof Attrs;

  const a: Attrs = { httponly: false, secure: false, samesite: "lax", path: "/", domain: "unset", maxage: "unset" };
  const sid = newSid();
  const header = byId("set-cookie");
  const reqs = byId("reqs");
  const note = byId("attr-note");

  // What the browser does with the Set-Cookie header, then with each request.
  const stored = () => !(a.samesite === "none" && !a.secure) && a.maxage !== "0";
  const hostOk = (host: string) => (a.domain === "unset" ? host === HOST : host === HOST || host.endsWith(`.${HOST}`));
  const sameSiteOk = (r: Req) => !r.cross || a.samesite === "none" || (a.samesite === "lax" && !!r.link);
  const sends = (r: Req) => () => stored() && (!a.secure || r.scheme === "https") && hostOk(r.host) && r.path.startsWith(a.path) && sameSiteOk(r);

  type Row = { what: string; where: string; risk: boolean; yes: string; no: string; has: () => boolean };
  const SENT = { yes: "sent", no: "not sent" };
  const rows: Row[] = [
    { what: "A script on the page", where: "document.cookie", risk: true, yes: "reads it", no: "can't read it", has: () => stored() && !a.httponly },
    { what: "Plain HTTP on café Wi-Fi", where: `http://${HOST}/account`, risk: true, ...SENT, has: sends({ scheme: "http", host: HOST, path: "/account" }) },
    { what: "Your account page", where: `https://${HOST}/account`, risk: false, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/account" }) },
    { what: "Your cart", where: `https://${HOST}/cart`, risk: false, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/cart" }) },
    { what: "A subdomain", where: `https://api.${HOST}/me`, risk: false, ...SENT, has: sends({ scheme: "https", host: `api.${HOST}`, path: "/me" }) },
    { what: "A link on news.test", where: `GET https://${HOST}/account`, risk: false, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/account", cross: true, link: true }) },
    { what: "A hidden form on evil.test", where: `POST https://${HOST}/transfer`, risk: true, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/transfer", cross: true }) },
    { what: "After a browser restart", where: "close and reopen", risk: false, yes: "kept", no: "gone", has: () => stored() && a.maxage === "3600" },
  ];

  const SAMESITE: Record<SameSite, string> = { strict: "Strict", lax: "Lax", none: "None" };
  function headerHtml() {
    const part = (k: Key, text: string) => `<span data-a="${k}">; ${esc(text)}</span>`;
    return (
      `<span class="k">Set-Cookie:</span> sid=${sidHtml(sid, 10)}` +
      part("path", `Path=${a.path}`) +
      (a.domain !== "unset" ? part("domain", `Domain=${a.domain}`) : "") +
      (a.maxage !== "unset" ? part("maxage", `Max-Age=${a.maxage}`) : "") +
      (a.httponly ? part("httponly", "HttpOnly") : "") +
      (a.secure ? part("secure", "Secure") : "") +
      part("samesite", `SameSite=${SAMESITE[a.samesite]}`)
    );
  }

  let prev: boolean[] = [];
  function paint(changed?: Key) {
    header.innerHTML = headerHtml();
    const now = rows.map((row) => row.has());
    reqs.innerHTML = rows
      .map((row, k) => {
        const yes = now[k];
        const tone = row.risk ? (yes ? "bad" : "ok") : yes ? "" : "off";
        const icon: IconName = row.risk ? (yes ? "warning" : "check") : yes ? "check" : "x";
        return `<div class="req"><div class="req-what"><span>${esc(row.what)}</span><code>${esc(row.where)}</code></div><span class="status ${tone}">${svg(icon)}${yes ? row.yes : row.no}</span></div>`;
      })
      .join("");

    const dropped = a.samesite === "none" && !a.secure;
    note.hidden = !dropped && a.maxage !== "0";
    note.innerHTML = dropped
      ? `${svg("warning")}SameSite=None without Secure is rejected, so nothing is stored`
      : a.maxage === "0"
        ? `${svg("warning")}Max-Age=0 deletes the cookie at once. Logout uses this`
        : "";

    if (changed) {
      flash(header.querySelector(`[data-a="${changed}"]`));
      now.forEach((v, k) => {
        if (v !== prev[k]) flash(reqs.children[k]);
      });
      lightCode("set-cookie", changed);
      lightCode("rules", changed);
    }
    prev = now;
  }

  const onSwitch = (key: "httponly" | "secure") =>
    byId(`attr-${key}`).addEventListener("checkedchange", (e) => {
      a[key] = !!(e as CustomEvent<{ value: boolean }>).detail.value;
      paint(key);
    });
  const onPick = (key: "samesite" | "path" | "domain" | "maxage") =>
    byId(`attr-${key}`).addEventListener("valuechange", (e) => {
      const value = (e as CustomEvent<{ value: string | null }>).detail.value;
      if (value == null) return;
      if (key === "samesite") a.samesite = value as SameSite;
      else a[key] = value;
      paint(key);
    });
  onSwitch("httponly");
  onSwitch("secure");
  onPick("samesite");
  onPick("path");
  onPick("domain");
  onPick("maxage");
  paint();
}

/* ---------- 03 Logging out ---------- */
{
  const root = byId("flow-logout");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  type Choice = "cookie" | "session";
  const state = { sid: "", choice: null as Choice | null, alive: true };
  const light = (logout: string | string[] | null, guard: string | string[] | null) => {
    lightCode("logout", logout);
    lightCode("guard", guard);
  };
  const jars = (you: boolean) => `${label("Cookie jars")}
    <div class="compare" style="margin-top:0">
      <div><span class="lab">you</span><span class="val${you ? "" : " off"}">${you ? `sid=${sidHtml(state.sid)}` : "empty"}</span></div>
      <div><span class="lab">attacker</span><span class="val">sid=${sidHtml(state.sid)}</span></div>
    </div>`;
  const store = (alive: boolean) =>
    `${label("Session store")}<pre class="json">${alive ? jsonHtml({ [state.sid]: { userId: "42" } }) : "{}"}</pre>`;

  const steps: Step[] = [
    {
      caption: "An attacker got a copy of your session cookie",
      button: "Attacker uses it",
      enter() {
        light(null, null);
        flow.active(["you", "attacker"]);
        state.sid = newSid();
        state.choice = null;
        state.alive = true;
        panel.innerHTML = `${jars(true)}<p class="note">${svg("warning")}Same id, so to the server you look the same</p>`;
      },
    },
    {
      pending: "Sending…",
      caption: "The id is still in the store, so the attacker is in",
      button: "Log out",
      async enter(ctx) {
        light(null, "lookup");
        flow.active("attacker");
        panel.innerHTML = store(true);
        await flow.move(ctx, "attacker", "server", `Cookie: sid=${short(state.sid, 6)}`, "bad");
        flow.active("server");
        light(null, ["lookup", "ok"]);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}Session found. The server thinks it's you</div>`);
        await flow.move(ctx, "server", "attacker", "200 OK", "ok");
        flow.active("attacker");
      },
    },
    {
      caption: "Pick what Log out does",
      button: "Log out",
      validate() {
        const ok = state.choice !== null;
        const hint = panel.querySelector<HTMLElement>(".cookie-note");
        if (hint) hint.hidden = ok;
        return ok;
      },
      enter() {
        light(null, null);
        flow.active("you");
        state.alive = true;
        const value = state.choice ? ` default-value="${state.choice}"` : "";
        panel.innerHTML = `<ui-field class="field">
            <ui-field-label>Log out</ui-field-label>
            <ui-segmented-control${value}>
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="cookie">Clear the cookie</ui-segmented-control-item>
              <ui-segmented-control-item value="session">Delete the session too</ui-segmented-control-item>
            </ui-segmented-control>
          </ui-field>
          <p class="note cookie-note" hidden>${svg("warning")}Pick one first</p>`;
        panel.querySelector("ui-segmented-control")!.addEventListener("valuechange", (e) => {
          const v = (e as CustomEvent<{ value: string | null }>).detail.value;
          if (v === "cookie" || v === "session") state.choice = v;
          panel.querySelector<HTMLElement>(".cookie-note")!.hidden = true;
          light(state.choice === "session" ? ["destroy", "clear"] : "clear", null);
        });
      },
    },
    {
      pending: "Logging out…",
      caption: () => (state.alive ? "Your cookie is gone, but the session is still in the store" : "The session is gone, and your cookie too"),
      button: "Attacker tries again",
      async enter(ctx) {
        const kill = state.choice === "session";
        state.alive = true;
        light(null, null);
        flow.active("you");
        panel.innerHTML = `${label("Request", ` <b>POST /logout</b>`)}<pre class="http"><span class="k">Cookie:</span> sid=${sidHtml(state.sid)}</pre>`;
        await flow.move(ctx, "you", "server", "POST /logout");
        flow.active("server");
        panel.innerHTML = store(true);
        if (kill) {
          light("destroy", null);
          await ctx.wait(700);
          state.alive = false;
          panel.innerHTML = `${store(false)}<div class="check-row ok reveal">${svg("check")}Deleted ${sidHtml(state.sid, 8)} from the store</div>`;
          await ctx.wait(900);
        } else {
          panel.insertAdjacentHTML("beforeend", `<p class="note reveal">${svg("warning")}Skipped sessions.delete(), so the row stays</p>`);
          await ctx.wait(900);
        }
        light("clear", null);
        await flow.move(ctx, "server", "you", "Set-Cookie: sid=; Max-Age=0", "token");
        flow.active("you");
        panel.innerHTML = `${store(state.alive)}<div style="margin-top:16px">${jars(false)}</div>`;
      },
    },
    {
      pending: "Trying again…",
      caption: () => (state.alive ? "The session still lives, so the stolen copy still works" : "No session behind the id, so the stolen copy is useless"),
      button: "Start over",
      async enter(ctx) {
        light(null, "lookup");
        flow.active("attacker");
        panel.innerHTML = store(state.alive);
        await flow.move(ctx, "attacker", "server", `Cookie: sid=${short(state.sid, 6)}`, "bad");
        flow.active("server");
        await ctx.wait(500);
        if (state.alive) {
          light(null, ["lookup", "ok"]);
          panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}Session found. The attacker is still in</div>`);
          await flow.move(ctx, "server", "attacker", "200 OK", "ok");
        } else {
          light(null, ["lookup", "reject"]);
          panel.insertAdjacentHTML(
            "beforeend",
            `<div class="check-row ok reveal">${svg("check")}No session for this id, so 401</div>
            <p class="note reveal" style="--d:600ms">${svg("warning")}A JWT can't be pulled back like this. It works until it expires</p>`,
          );
          await flow.move(ctx, "server", "attacker", "401", "bad");
        }
        flow.active("attacker");
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}
