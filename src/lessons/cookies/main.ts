import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy);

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
  const S = T.session;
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
      caption: S.write,
      button: S.logIn,
      validate: () => form()!.reportValidity(),
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `
          <form class="form-stack" novalidate>
            <ui-field class="field"><ui-field-label>${S.email}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" name="email" type="email" value="${esc(state.email)}" placeholder="you@example.com" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>
            <ui-field class="field"><ui-field-label>${S.password}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" class="masked" name="secret" type="text" value="${esc(state.password)}" placeholder="${S.passwordPlaceholder}" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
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
      pending: S.sending,
      caption: S.goesToServer,
      button: S.makeSession,
      async enter(ctx) {
        readForm();
        light("send");
        flow.active("browser");
        panel.innerHTML = `${label(S.request, ` <b>POST /login</b>`)}<pre class="json">${jsonHtml({ email: state.email, password: dots(state.password.length) })}</pre>`;
        await flow.move(ctx, "browser", "server", S.emailPassword);
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${S.checksOut}</div>`);
      },
    },
    {
      pending: S.making,
      caption: S.picksId,
      button: S.sendCookie,
      async enter(ctx) {
        light("session");
        flow.active("server");
        state.sid = newSid();
        const p = pipe([{ k: S.user, v: "42" }, { op: S.random, icon: "dice", dur: 900, color: "var(--amber)" }, { k: S.sessionId, v: esc(state.sid), cls: "sid" }]);
        panel.innerHTML = `${label(S.newSession)}${p.html}`;
        await ctx.wait(p.end + 200);
        await flow.move(ctx, "server", "store", S.save(short(state.sid, 6)));
        flow.active("store");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${label(S.sessionStore)}<pre class="json">${jsonHtml({ [state.sid]: { userId: "42", email: state.email, expires: S.inOneHour } })}</pre></div>`,
        );
      },
    },
    {
      pending: S.sendingCookie,
      caption: S.setCookieKeeps,
      button: S.openAccount,
      async enter(ctx) {
        light("cookie");
        flow.active("server");
        panel.innerHTML = `${label(S.response, ` <b>200 OK</b>`)}<pre class="http"><span class="k">Set-Cookie:</span> sid=${sidHtml(state.sid)}; Path=/; HttpOnly; Secure</pre>`;
        await flow.move(ctx, "server", "browser", "Set-Cookie: sid", "token");
        flow.active("browser");
        panel.innerHTML = `${label(S.cookieJar, ` <b>${HOST}</b>`)}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">${S.name}</span><span class="val">sid</span></div>
            <div><span class="lab">${S.value}</span><span class="val">${sidHtml(state.sid)}</span></div>
            <div><span class="lab">${S.flags}</span><span class="val">HttpOnly, Secure</span></div>
          </div>
          <div class="check-row ok reveal">${svg("lock")}${S.cantRead}</div>`;
      },
    },
    {
      pending: S.opening,
      caption: S.addsByItself,
      button: S.lookUpSession,
      async enter(ctx) {
        light("request");
        flow.active("browser");
        panel.innerHTML = `${label(S.request, ` <b>GET /account</b>`)}<pre class="http"><span class="k">Host:</span> ${HOST}\n<span class="k">Cookie:</span> sid=${sidHtml(state.sid)}</pre>`;
        await flow.move(ctx, "browser", "server", `Cookie: sid=${short(state.sid, 6)}`, "token");
        flow.active("server");
      },
    },
    {
      pending: S.lookingUp,
      caption: S.knowsYou,
      button: S.sendPage,
      async enter(ctx) {
        light("lookup");
        flow.active(["server", "store"]);
        panel.innerHTML = `${label(S.sessionStore)}<p class="mono" style="margin:0">get(${sidHtml(state.sid, 10)})</p>`;
        await flow.move(ctx, "server", "store", `get ${short(state.sid, 6)}`);
        await flow.move(ctx, "store", "server", S.user42, "ok");
        flow.active("server");
        panel.innerHTML = `${label(S.sessionFound)}<pre class="json">${jsonHtml({ userId: "42", email: state.email })}</pre>
          <div class="check-row ok reveal">${svg("check")}${S.realSession}</div>`;
      },
    },
    {
      pending: S.sendingPage,
      caption: S.everyRequest,
      button: S.startOver,
      async enter(ctx) {
        light("data");
        flow.active("server");
        panel.innerHTML = `${label(S.response, ` <span class="status ok">${svg("check")}200 OK</span>`)}<pre class="json">${jsonHtml({ id: "42", email: state.email, orders: 3 })}</pre>`;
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
  const A = T.attrs;
  const W = A.rows;
  const SENT = { yes: A.sent, no: A.notSent };
  const rows: Row[] = [
    { what: W.script, where: "document.cookie", risk: true, yes: W.reads, no: W.cantRead, has: () => stored() && !a.httponly },
    { what: W.plainHttp, where: `http://${HOST}/account`, risk: true, ...SENT, has: sends({ scheme: "http", host: HOST, path: "/account" }) },
    { what: W.account, where: `https://${HOST}/account`, risk: false, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/account" }) },
    { what: W.cart, where: `https://${HOST}/cart`, risk: false, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/cart" }) },
    { what: W.subdomain, where: `https://api.${HOST}/me`, risk: false, ...SENT, has: sends({ scheme: "https", host: `api.${HOST}`, path: "/me" }) },
    { what: W.link, where: `GET https://${HOST}/account`, risk: false, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/account", cross: true, link: true }) },
    { what: W.form, where: `POST https://${HOST}/transfer`, risk: true, ...SENT, has: sends({ scheme: "https", host: HOST, path: "/transfer", cross: true }) },
    { what: W.restart, where: W.reopen, risk: false, yes: W.kept, no: W.gone, has: () => stored() && a.maxage === "3600" },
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
      ? `${svg("warning")}${A.noneNoSecure}`
      : a.maxage === "0"
        ? `${svg("warning")}${A.maxAgeZero}`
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
  const L = T.logout;
  const light = (logout: string | string[] | null, guard: string | string[] | null) => {
    lightCode("logout", logout);
    lightCode("guard", guard);
  };
  const jars = (you: boolean) => `${label(L.cookieJars)}
    <div class="compare" style="margin-top:0">
      <div><span class="lab">${L.you}</span><span class="val${you ? "" : " off"}">${you ? `sid=${sidHtml(state.sid)}` : L.empty}</span></div>
      <div><span class="lab">${L.attacker}</span><span class="val">sid=${sidHtml(state.sid)}</span></div>
    </div>`;
  const store = (alive: boolean) =>
    `${label(L.sessionStore)}<pre class="json">${alive ? jsonHtml({ [state.sid]: { userId: "42" } }) : "{}"}</pre>`;

  const steps: Step[] = [
    {
      caption: L.gotCopy,
      button: L.attackerUses,
      enter() {
        light(null, null);
        flow.active(["you", "attacker"]);
        state.sid = newSid();
        state.choice = null;
        state.alive = true;
        panel.innerHTML = `${jars(true)}<p class="note">${svg("warning")}${L.sameId}</p>`;
      },
    },
    {
      pending: L.sending,
      caption: L.stillInStore,
      button: L.logOut,
      async enter(ctx) {
        light(null, "lookup");
        flow.active("attacker");
        panel.innerHTML = store(true);
        await flow.move(ctx, "attacker", "server", `Cookie: sid=${short(state.sid, 6)}`, "bad");
        flow.active("server");
        light(null, ["lookup", "ok"]);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}${L.thinksYou}</div>`);
        await flow.move(ctx, "server", "attacker", "200 OK", "ok");
        flow.active("attacker");
      },
    },
    {
      caption: L.pick,
      button: L.logOut,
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
            <ui-field-label>${L.logOut}</ui-field-label>
            <ui-segmented-control${value}>
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="cookie">${L.clearCookie}</ui-segmented-control-item>
              <ui-segmented-control-item value="session">${L.deleteSession}</ui-segmented-control-item>
            </ui-segmented-control>
          </ui-field>
          <p class="note cookie-note" hidden>${svg("warning")}${L.pickFirst}</p>`;
        panel.querySelector("ui-segmented-control")!.addEventListener("valuechange", (e) => {
          const v = (e as CustomEvent<{ value: string | null }>).detail.value;
          if (v === "cookie" || v === "session") state.choice = v;
          panel.querySelector<HTMLElement>(".cookie-note")!.hidden = true;
          light(state.choice === "session" ? ["destroy", "clear"] : "clear", null);
        });
      },
    },
    {
      pending: L.loggingOut,
      caption: () => (state.alive ? L.cookieGone : L.bothGone),
      button: L.triesAgain,
      async enter(ctx) {
        const kill = state.choice === "session";
        state.alive = true;
        light(null, null);
        flow.active("you");
        panel.innerHTML = `${label(L.request, ` <b>POST /logout</b>`)}<pre class="http"><span class="k">Cookie:</span> sid=${sidHtml(state.sid)}</pre>`;
        await flow.move(ctx, "you", "server", "POST /logout");
        flow.active("server");
        panel.innerHTML = store(true);
        if (kill) {
          light("destroy", null);
          await ctx.wait(700);
          state.alive = false;
          panel.innerHTML = `${store(false)}<div class="check-row ok reveal">${svg("check")}${L.deleted(sidHtml(state.sid, 8))}</div>`;
          await ctx.wait(900);
        } else {
          panel.insertAdjacentHTML("beforeend", `<p class="note reveal">${svg("warning")}${L.skipped}</p>`);
          await ctx.wait(900);
        }
        light("clear", null);
        await flow.move(ctx, "server", "you", "Set-Cookie: sid=; Max-Age=0", "token");
        flow.active("you");
        panel.innerHTML = `${store(state.alive)}<div style="margin-top:16px">${jars(false)}</div>`;
      },
    },
    {
      pending: L.trying,
      caption: () => (state.alive ? L.stillWorks : L.useless),
      button: L.startOver,
      async enter(ctx) {
        light(null, "lookup");
        flow.active("attacker");
        panel.innerHTML = store(state.alive);
        await flow.move(ctx, "attacker", "server", `Cookie: sid=${short(state.sid, 6)}`, "bad");
        flow.active("server");
        await ctx.wait(500);
        if (state.alive) {
          light(null, ["lookup", "ok"]);
          panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}${L.stillIn}</div>`);
          await flow.move(ctx, "server", "attacker", "200 OK", "ok");
        } else {
          light(null, ["lookup", "reject"]);
          panel.insertAdjacentHTML(
            "beforeend",
            `<div class="check-row ok reveal">${svg("check")}${L.no401}</div>
            <p class="note reveal" style="--d:600ms">${svg("warning")}${L.jwtNote}</p>`,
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
