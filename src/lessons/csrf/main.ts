import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label, short } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy);

const BANK = "bank.test";
const EVIL = "evil.test";
const byId = (id: string) => document.getElementById(id)!;
const randomHex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
const row = (cls: "ok" | "bad", icon: IconName, text: string, reveal = true) =>
  `<div class="check-row ${cls}${reveal ? " reveal" : ""}">${svg(icon)}${text}</div>`;
const IGNORE = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" autocomplete="off" autocapitalize="off" spellcheck="false"`;
// Wraps the matching text in a highlight span, after escaping the rest.
const mark = (text: string, find: string, cls = "hl") => esc(text).replace(esc(find), `<span class="${cls}">${esc(find)}</span>`);

/* ---------- 01 The trap ---------- */
{
  const root = byId("flow-trap");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const P = T.trap;
  const state = { name: "", session: "" };
  const light = (tag: string | null) => {
    lightCode("trap", tag);
    lightCode("bank", tag);
  };
  const input = () => panel.querySelector("input");
  const cookie = () => `session=${state.session}`;
  const transfer = () => `POST /transfer HTTP/1.1\nHost: ${BANK}\nOrigin: https://${EVIL}\nCookie: ${cookie()}\n\nto=mallory&amount=1000`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: P.logInFirst,
      button: P.logIn,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label(P.loginForm, ` <b>https://${BANK}</b>`)}
          <ui-field class="field"><ui-field-label>${P.yourName}</ui-field-label><ui-input><input ${IGNORE} type="text" value="${esc(state.name)}" placeholder="${P.anyName}" maxlength="16" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.name = el.value.trim()));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: P.loggingIn,
      caption: () => P.setsCookie(BANK),
      button: () => P.visit(EVIL),
      async enter(ctx) {
        light("login");
        state.session ||= randomHex(8);
        flow.active("browser");
        panel.innerHTML = `${label(P.request)}<pre class="req">POST /login HTTP/1.1\nHost: ${BANK}\n\nname=${esc(state.name)}</pre>`;
        await flow.move(ctx, "browser", "bank", "POST /login");
        flow.active("bank");
        await flow.move(ctx, "bank", "browser", "Set-Cookie: session", "token");
        flow.active("browser");
        panel.innerHTML = `${label(P.cookieJar)}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">${P.site}</span><span class="val">${BANK}</span></div>
            <div><span class="lab">${P.cookie}</span><span class="val">${cookie()}</span></div>
            <div><span class="lab">SameSite</span><span class="val">None</span></div>
          </div>
          ${row("ok", "check", P.loggedIn(esc(short(state.name, 16))))}`;
      },
    },
    {
      pending: () => P.loading(EVIL),
      caption: P.harmless,
      button: P.letRun,
      async enter(ctx) {
        light("form");
        flow.active("browser");
        panel.innerHTML = `${label(P.addressBar, ` <b>https://${EVIL}</b>`)}`;
        await flow.move(ctx, "browser", "evil", "GET /");
        flow.active("evil");
        await flow.move(ctx, "evil", "browser", "index.html", "bad");
        flow.active("browser");
        panel.innerHTML = `${label(P.whatYouSee)}<div class="trap-card">${P.cats}</div>
          <div class="reveal" style="margin-top:16px">${label(P.whatYouDont)}<pre class="req">&lt;form action="https://${BANK}/transfer" method="POST"&gt;
  to=<span class="hl">mallory</span>  amount=<span class="hl">1000</span>
&lt;/form&gt;</pre></div>`;
      },
    },
    {
      pending: P.submitting,
      caption: () => P.sendsWith(BANK),
      button: P.seeBank,
      async enter(ctx) {
        light("submit");
        flow.active("browser");
        panel.innerHTML = `${label(P.request, ` <b>${P.sentBy(EVIL)}</b>`)}<pre class="req">${mark(transfer(), `Cookie: ${cookie()}`)}</pre>
          ${row("bad", "cookie", P.everyRequest(BANK))}`;
        await flow.move(ctx, "browser", "bank", "POST /transfer + cookie", "bad");
        flow.active("bank");
      },
    },
    {
      pending: P.checking,
      caption: P.moves,
      button: P.startOver,
      async enter(ctx) {
        light("transfer");
        flow.active("bank");
        panel.innerHTML = `${label(P.bankChecks)}
          ${row("ok", "check", P.belongs(cookie(), esc(short(state.name, 16))))}
          <div class="compare reveal" style="--d:300ms">
            <div><span class="lab">${P.balance}</span><span class="val">${P.balanceFrom} → <span class="loss">${P.balanceTo}</span></span></div>
            <div><span class="lab">${P.sentTo}</span><span class="val">mallory</span></div>
          </div>`;
        await ctx.wait(900);
        await flow.move(ctx, "bank", "browser", "200 OK", "bad");
        flow.active("browser");
        panel.insertAdjacentHTML("beforeend", row("bad", "x", P.neverClicked(BANK)));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Defenses ---------- */
{
  const D = T.defenses;
  type Attack = "form" | "img" | "link";
  type SameSite = "none" | "lax" | "strict";
  const ATTACKS: Record<Attack, { html: string; method: "GET" | "POST"; topLevel: boolean; origin: boolean }> = {
    form: { html: `<form action="https://${BANK}/transfer" method="POST">…</form>\n<script>document.forms[0].submit()</script>`, method: "POST", topLevel: true, origin: true },
    img: { html: `<img src="https://${BANK}/transfer?to=mallory&amount=1000">`, method: "GET", topLevel: false, origin: false },
    link: { html: `<a href="https://${BANK}/transfer?to=mallory&amount=1000">\n  ${D.claimPrize}\n</a>`, method: "GET", topLevel: true, origin: false },
  };
  const LABEL: Record<SameSite, string> = { none: "None", lax: "Lax", strict: "Strict" };
  const session = randomHex(8);
  const htmlEl = byId("def-html");
  const out = byId("def-out");
  const reqEl = byId("def-req");
  const checksEl = byId("def-checks");
  const status = byId("def-status");
  const visitWrap = byId("visit-wrap");
  const s = { attack: "form" as Attack, sameSite: "none" as SameSite, token: false, origin: false, visited: false };

  function request(sent: boolean) {
    const a = ATTACKS[s.attack];
    const lines = [a.method === "POST" ? "POST /transfer HTTP/1.1" : "GET /transfer?to=mallory&amount=1000 HTTP/1.1", `Host: ${BANK}`];
    if (a.origin) lines.push(`Origin: https://${EVIL}`);
    lines.push(sent ? `Cookie: session=${session}` : `Cookie: ${D.none}`);
    if (a.method === "POST") lines.push("", "to=mallory&amount=1000");
    return lines.join("\n");
  }

  // Plays the request through the browser's cookie rule, then the server's checks, in order.
  function judge() {
    const a = ATTACKS[s.attack];
    const how = s.attack === "form" ? D.howForm : s.attack === "img" ? D.howImg : D.howLink;
    const sent = s.sameSite === "none" || (s.sameSite === "lax" && a.method === "GET" && a.topLevel);
    const rows: string[] = [];
    const tags = ["samesite"];
    rows.push(
      sent
        ? row("bad", "cookie", D.sends(LABEL[s.sameSite], how), false)
        : row("ok", "shield", D.leaves(LABEL[s.sameSite], how), false),
    );
    const done = (blocked: string | null) => ({ rows, tags, sent, blocked });

    if (s.origin) {
      tags.push("origin");
      if (a.origin) {
        tags.push("originbad");
        rows.push(row("ok", "shield", D.wrongOrigin(EVIL), false));
        return done("403 wrong origin");
      }
      rows.push(row("bad", "x", D.noOriginGet, false));
    }
    tags.push("session");
    if (!sent) {
      tags.push("nosession");
      rows.push(row("ok", "shield", D.noCookie, false));
      return done("401 log in");
    }
    if (s.token) {
      tags.push("token", "tokenbad");
      rows.push(row("ok", "shield", D.cantKnow(EVIL), false));
      return done("403 bad token");
    }
    tags.push("move");
    rows.push(row("bad", "x", D.validSession, false));
    return done(null);
  }

  function paint() {
    htmlEl.textContent = ATTACKS[s.attack].html;
    if (!s.visited) {
      out.hidden = true;
      status.className = "status";
      status.textContent = D.pick;
      lightCode("defenses", null);
      return;
    }
    const v = judge();
    out.hidden = false;
    reqEl.innerHTML = v.sent ? mark(request(true), `Cookie: session=${session}`) : esc(request(false));
    checksEl.innerHTML = v.rows.join("");
    status.className = `status ${v.blocked ? "ok" : "bad"}`;
    status.innerHTML = v.blocked ? `${svg("shield")}${D.blocked(v.blocked)}` : `${svg("x")}${D.wentThrough}`;
    lightCode("defenses", v.tags);
    flash(status);
  }

  const watch = (id: string, set: (value: string) => void) =>
    byId(id).addEventListener("valuechange", (e) => {
      const value = (e as CustomEvent<{ value: string | null }>).detail.value;
      if (value == null) return;
      set(value);
      paint();
    });
  watch("attack-input", (v) => (s.attack = v as Attack));
  watch("samesite-input", (v) => (s.sameSite = v as SameSite));
  watch("token-input", (v) => (s.token = v === "on"));
  watch("origin-input", (v) => (s.origin = v === "on"));
  visitWrap.addEventListener("action", () => {
    s.visited = true;
    paint();
  });
  paint();
}

/* ---------- 03 The CSRF token ---------- */
{
  const root = byId("flow-token");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const K = T.token;
  const state = { token: "", amount: "", guess: "" };
  const light = (bank: string | string[] | null, evil: string | null = null) => {
    lightCode("issue", bank);
    lightCode("evil", evil);
  };
  const input = () => panel.querySelector("input");
  const hidden = (token: string) => `&lt;input type="hidden" name="csrf" value="<span class="tok">${token}</span>"&gt;`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: () => K.open(BANK),
      button: K.openPage,
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label(K.goal)}<p style="margin:0">${K.goalText(EVIL)}</p>`;
      },
    },
    {
      pending: K.loadingForm,
      caption: K.hidesSecret,
      button: K.send,
      validate: () => input()!.reportValidity(),
      async enter(ctx) {
        light("issue");
        flow.active("browser");
        panel.innerHTML = `${label(K.request)}<pre class="req">GET /transfer HTTP/1.1\nHost: ${BANK}</pre>`;
        await flow.move(ctx, "browser", "bank", "GET /transfer");
        flow.active("bank");
        state.token = randomHex(16);
        await flow.move(ctx, "bank", "browser", `form + ${state.token.slice(0, 6)}…`, "token");
        flow.active("browser");
        panel.innerHTML = `${label(K.transferForm, ` <b>https://${BANK}/transfer</b>`)}
          <div class="form-stack">
            <div class="compare" style="margin-top:0"><div><span class="lab">${K.to}</span><span class="val">alice</span></div></div>
            <ui-field class="field"><ui-field-label>${K.amount}</ui-field-label><ui-input><input ${IGNORE} type="text" inputmode="numeric" pattern="[0-9]{1,5}" value="${esc(state.amount)}" placeholder="${K.anyAmount}" maxlength="5" required /></ui-input></ui-field>
          </div>
          <pre class="req" style="margin-top:14px">${hidden(state.token)}</pre>`;
        const el = input()!;
        el.addEventListener("input", () => (state.amount = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: K.sending,
      caption: K.matches,
      button: () => K.nowTry(EVIL),
      async enter(ctx) {
        light(["check", "accept"]);
        flow.active("browser");
        panel.innerHTML = `${label(K.request)}<pre class="req">POST /transfer HTTP/1.1\nHost: ${BANK}\n\nto=alice&amount=${esc(state.amount)}&csrf=<span class="tok">${state.token}</span></pre>`;
        await flow.move(ctx, "browser", "bank", `csrf: ${state.token.slice(0, 6)}…`, "token");
        flow.active("bank");
        panel.innerHTML = `${label(K.bankCompares)}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">${K.form}</span><span class="val tok">${state.token}</span></div>
            <div><span class="lab">${K.session}</span><span class="val tok">${state.token}</span></div>
          </div>
          ${row("ok", "check", K.sameToken(esc(state.amount)))}`;
      },
    },
    {
      pending: () => K.triesRead(EVIL),
      caption: () => K.cantRead(EVIL),
      button: K.submitGuess,
      async enter(ctx) {
        light(null, "read");
        flow.active("evil");
        panel.innerHTML = `${label(K.scriptOn, ` <b>https://${EVIL}</b>`)}<pre class="req">fetch("https://${BANK}/transfer")</pre>`;
        await flow.move(ctx, "evil", "browser", "fetch(bank.test)", "bad");
        flow.active("browser");
        await flow.move(ctx, "browser", "bank", "GET /transfer", "bad");
        flow.active("bank");
        await flow.move(ctx, "bank", "browser", "form + token", "token");
        flow.active("browser");
        panel.innerHTML = `${label(K.evilGets)}<pre class="req"><span class="hl">TypeError: Failed to fetch</span></pre>
          ${row("ok", "shield", K.noCors(BANK))}`;
      },
    },
    {
      pending: K.submitting,
      caption: K.wrong,
      button: K.startOver,
      async enter(ctx) {
        light(["check", "reject"], "guess");
        state.guess = randomHex(16);
        flow.active("browser");
        await flow.move(ctx, "browser", "bank", `csrf: ${state.guess.slice(0, 6)}…`, "bad");
        flow.active("bank");
        panel.innerHTML = `${label(K.bankCompares)}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">${K.form}</span><span class="val bad">${state.guess}</span></div>
            <div><span class="lab">${K.session}</span><span class="val tok">${state.token}</span></div>
          </div>
          ${row("ok", "shield", K.nothingMoved)}`;
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
