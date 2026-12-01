import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy);

const PAGE = "https://app.test";
const API = "https://api.test";
const USER = { name: "Ana", plan: "pro" };
const byId = (id: string) => document.getElementById(id)!;

// An HTTP message as a <pre>. A line can carry a class: hl for what to look at, add for a new header, miss for an absent one.
type Line = string | [string, "hl" | "add" | "miss"];
const msg = (lines: Line[], extra = "") =>
  `<pre class="msg ${extra}">${lines.map((l) => (typeof l === "string" ? esc(l) : `<span class="${l[1]}">${esc(l[0])}</span>`)).join("\n")}</pre>`;
const row = (ok: boolean, text: string, delay = 0) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${delay}ms">${svg(ok ? "check" : "x")}${text}</div>`;
const blockedBy = (url: string, why: string) =>
  `Access to fetch at '${url}' from origin '${PAGE}' has been blocked by CORS policy: ${why}`;
const valueOf = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;

/* ---------- 01 Blocked, then allowed ---------- */
{
  const root = byId("flow-blocked");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (tags: string | string[] | null) => {
    lightCode("page", tags);
    lightCode("server", tags);
    lightCode("check", tags);
  };
  const B = T.blocked;
  const request = () => msg(["GET /me HTTP/1.1", "Host: api.test", [`Origin: ${PAGE}`, "hl"]]);
  const response = (allow: boolean) =>
    msg([
      "HTTP/1.1 200 OK",
      allow ? [`Access-Control-Allow-Origin: ${PAGE}`, "add"] : [`Access-Control-Allow-Origin: ${T.msg.missing}`, "miss"],
      "Content-Type: application/json",
      "",
      JSON.stringify(USER),
    ]);

  const steps: Step[] = [
    {
      caption: B.wants,
      button: B.callApi,
      enter() {
        light(null);
        flow.active("page");
        panel.innerHTML = `${label(B.twoOrigins, `<a href="#origin">${B.whatsOrigin}</a>`)}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">${B.page}</span><span class="val">${PAGE}</span></div>
            <div><span class="lab">${B.api}</span><span class="val">${API}/me</span></div>
          </div>
          <div class="check-row bad">${svg("x")}${B.differentHost}</div>`;
      },
    },
    {
      pending: B.sending,
      caption: B.addsOrigin,
      button: B.serverAnswers,
      async enter(ctx) {
        light("send");
        flow.active("page");
        panel.innerHTML = `${label(B.request, ` <b>${API}/me</b>`)}${request()}`;
        await flow.move(ctx, "page", "browser", "fetch()");
        flow.active("browser");
        await flow.move(ctx, "browser", "api", "Origin: app.test", "token");
        flow.active("api");
      },
    },
    {
      pending: B.answering,
      caption: B.noHeader,
      button: B.browserChecks,
      async enter(ctx) {
        light("handler");
        flow.active("api");
        panel.innerHTML = `${label(B.response)}${response(false)}`;
        await flow.move(ctx, "api", "browser", "200 OK");
        flow.active("browser");
      },
    },
    {
      pending: B.checking,
      caption: B.hides,
      button: B.fixServer,
      async enter(ctx) {
        light(["check", "blocked"]);
        flow.active("browser");
        panel.innerHTML = `${label(B.browserCheck)}
          ${row(true, B.arrived)}
          ${row(false, B.noAcao, 500)}
          <p class="console reveal" style="--d:1100ms">${esc(blockedBy(`${API}/me`, "No 'Access-Control-Allow-Origin' header is present on the requested resource."))}</p>`;
        await ctx.wait(1500);
        await flow.move(ctx, "browser", "page", "TypeError", "bad");
        flow.active("page");
        panel.insertAdjacentHTML("beforeend", `<p class="note reveal">${svg("warning")}${B.stillRan}</p>`);
      },
    },
    {
      caption: B.addsOne,
      button: B.callAgain,
      enter() {
        light("allow");
        flow.active("api");
        panel.innerHTML = `${label(B.newResponse)}${response(true)}`;
      },
    },
    {
      pending: B.callingAgain,
      caption: B.matches,
      button: B.startOver,
      async enter(ctx) {
        light("send");
        flow.active("browser");
        panel.innerHTML = `${label(B.request, ` <b>${API}/me</b>`)}${request()}`;
        await flow.move(ctx, "browser", "api", "Origin: app.test", "token");
        flow.active("api");
        light("allow");
        panel.innerHTML = `${label(B.response)}${response(true)}`;
        await flow.move(ctx, "api", "browser", "200 + Allow-Origin", "ok");
        flow.active("browser");
        light(["check", "pass"]);
        panel.insertAdjacentHTML("beforeend", row(true, B.allowIs(PAGE)));
        await ctx.wait(900);
        await flow.move(ctx, "browser", "page", JSON.stringify(USER), "ok");
        flow.active("page");
        light(["pass", "read"]);
        panel.innerHTML = `${label(B.reads, ` <b>user</b>`)}<pre class="json reveal">${jsonHtml(USER)}</pre>`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Same origin ---------- */
{
  const input = byId("origin-input") as HTMLInputElement;
  const partsEl = byId("origin-parts");
  const rowsEl = byId("origin-rows");
  const status = byId("origin-status");
  const DEFAULT_PORT: Record<string, string> = { "http:": "80", "https:": "443" };
  const page = { scheme: "https", host: "app.test", port: "443" };
  type Part = keyof typeof page;
  const O = T.origin;
  const NAMES: Record<Part, string> = O.names;
  const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} ${O.and} ${words.at(-1)}` : words[0]);

  function parse(raw: string) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return null;
    }
    if (!(url.protocol in DEFAULT_PORT) || !url.hostname) return null;
    return {
      scheme: url.protocol.slice(0, -1),
      host: url.hostname,
      port: url.port || DEFAULT_PORT[url.protocol],
      implied: !url.port,
      path: url.pathname + url.search,
    };
  }

  const grid = (other: Record<Part, string> | null) =>
    `<span></span><span class="head">${O.thisPage}</span><span class="head">${O.yourUrl}</span><span></span>` +
    (Object.keys(page) as Part[])
      .map((k) => {
        const same = other ? other[k] === page[k] : null;
        const mark = same === null ? "<span></span>" : `<span class="mark ${same ? "ok" : "bad"}">${svg(same ? "check" : "x")}</span>`;
        return `<span class="lab">${NAMES[k]}</span><span class="val">${page[k]}</span><span class="val${same === false ? " bad" : ""}">${other ? esc(other[k]) : "-"}</span>${mark}`;
      })
      .join("");

  function paint() {
    const raw = input.value.trim();
    const url = raw ? parse(raw) : null;
    if (!url) {
      partsEl.innerHTML = `<span class="empty">${raw ? O.startWith : O.writeUrl}</span>`;
      rowsEl.innerHTML = grid(null);
      status.className = raw ? "status bad" : "status";
      status.innerHTML = raw ? `${svg("x")}${O.notUrl}` : "";
      lightCode("origin", null);
      return;
    }
    const diffs = (Object.keys(page) as Part[]).filter((k) => url[k] !== page[k]);
    const part = (k: Part, text: string, cls = "") => `<span class="${[cls, diffs.includes(k) ? "diff" : ""].join(" ").trim()}">${esc(text)}</span>`;
    partsEl.innerHTML =
      part("scheme", `${url.scheme}://`) + part("host", url.host) + part("port", `:${url.port}`, url.implied ? "implied" : "") + `<span class="path">${esc(url.path)}</span>`;
    rowsEl.innerHTML = grid(url);
    status.className = `status ${diffs.length ? "bad" : "ok"}`;
    status.innerHTML = diffs.length
      ? `${svg("x")}${O.cross(list(diffs.map((k) => NAMES[k])))}`
      : `${svg("check")}${O.same}`;
    lightCode("origin", diffs.length ? diffs : ["scheme", "host", "port"]);
  }

  input.addEventListener("input", () => {
    paint();
    flash(status);
  });
  document.querySelectorAll<HTMLElement>("#origin [data-try]").forEach((b) =>
    b.addEventListener("action", () => {
      input.value = b.dataset.try!;
      paint();
      flash(status);
    }),
  );
  paint();
}

/* ---------- 03 Preflight ---------- */
{
  const root = byId("flow-preflight");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const URL_PUT = `${API}/notes/1`;
  const P = T.preflight;
  const state = { origin: "none", methods: "none", headers: "none" };
  type Key = keyof typeof state;
  const OPTIONS: Record<Key, { label: string; items: [string, string][] }> = {
    origin: { label: "Allow-Origin", items: [["none", P.notSent], ["star", "*"], ["app", "https://app.test"]] },
    methods: { label: "Allow-Methods", items: [["none", P.notSent], ["get", "GET"], ["getput", "GET, PUT"]] },
    headers: { label: "Allow-Headers", items: [["none", P.notSent], ["ctype", "Content-Type"]] },
  };
  const allowOrigin = () => (state.origin === "star" ? "*" : state.origin === "app" ? PAGE : null);
  const allowMethods = () => (state.methods === "get" ? "GET" : state.methods === "getput" ? "GET, PUT" : null);
  const allowHeaders = () => (state.headers === "ctype" ? "Content-Type" : null);
  const checks = () => ({
    origin: allowOrigin() !== null,
    methods: allowMethods()?.includes("PUT") ?? false,
    headers: allowHeaders() !== null,
  });
  const passed = () => Object.values(checks()).every(Boolean);
  // Server lines for the headers that are on, or for the ones still missing
  const sentTags = () => (Object.keys(state) as Key[]).filter((k) => state[k] !== "none");
  const failTags = () => (Object.entries(checks()) as [Key, boolean][]).filter(([, ok]) => !ok).map(([k]) => k);
  const light = (pageTags: string | string[] | null, serverTags: string | string[] | null) => {
    lightCode("pf-page", pageTags);
    lightCode("pf-server", serverTags);
  };

  const control = (k: Key) =>
    `<ui-field class="field"><ui-field-label>${OPTIONS[k].label}</ui-field-label><ui-segmented-control data-key="${k}" default-value="${state[k]}"><ui-segmented-control-indicator></ui-segmented-control-indicator>${OPTIONS[k].items
      .map(([v, t]) => `<ui-segmented-control-item value="${v}">${esc(t)}</ui-segmented-control-item>`)
      .join("")}</ui-segmented-control></ui-field>`;

  const preflightResponse = () => {
    const lines: Line[] = ["HTTP/1.1 204 No Content"];
    const o = allowOrigin();
    const m = allowMethods();
    const h = allowHeaders();
    if (o) lines.push([`Access-Control-Allow-Origin: ${o}`, "add"]);
    if (m) lines.push([`Access-Control-Allow-Methods: ${m}`, "add"]);
    if (h) lines.push([`Access-Control-Allow-Headers: ${h}`, "add"]);
    if (!o && !m && !h) lines.push([T.msg.noCors, "miss"]);
    return msg(lines);
  };

  const firstFailure = () => {
    const c = checks();
    if (!c.origin) return "Response to preflight request doesn't pass access control check: No 'Access-Control-Allow-Origin' header is present on the requested resource.";
    if (!c.methods) return "Method PUT is not allowed by Access-Control-Allow-Methods in preflight response.";
    return "Request header field content-type is not allowed by Access-Control-Allow-Headers in preflight response.";
  };

  const steps: Step[] = [
    {
      caption: P.pick,
      button: P.sendPut,
      enter() {
        light("put", sentTags());
        flow.active("browser");
        panel.innerHTML = `${label(P.answersWith)}<div class="cors-controls">${(Object.keys(state) as Key[]).map(control).join("")}</div>`;
        panel.querySelectorAll<HTMLElement>("ui-segmented-control").forEach((el) =>
          el.addEventListener("valuechange", (e) => {
            const k = el.dataset.key as Key;
            state[k] = valueOf(e) ?? state[k];
            light("put", sentTags());
          }),
        );
      },
    },
    {
      pending: P.askingFirst,
      caption: P.notSimple,
      button: P.serverAnswers,
      async enter(ctx) {
        light(["method", "ctype"], "options");
        flow.active("browser");
        panel.innerHTML = `${label(P.preflight, ` <b>OPTIONS /notes/1</b>`)}${msg([
          "OPTIONS /notes/1 HTTP/1.1",
          "Host: api.test",
          `Origin: ${PAGE}`,
          ["Access-Control-Request-Method: PUT", "hl"],
          ["Access-Control-Request-Headers: content-type", "hl"],
        ])}
          <p class="note">${svg("clock")}${P.waits}</p>`;
        await flow.move(ctx, "browser", "api", "OPTIONS", "token");
        flow.active("api");
      },
    },
    {
      pending: P.answering,
      caption: P.answersPicked,
      button: P.browserChecks,
      async enter(ctx) {
        light(null, ["options", ...sentTags()]);
        flow.active("api");
        panel.innerHTML = `${label(P.preflightResponse)}${preflightResponse()}`;
        await flow.move(ctx, "api", "browser", "204", "token");
        flow.active("browser");
      },
    },
    {
      pending: P.checking,
      caption: () => (passed() ? P.allPass : P.oneFails),
      button: () => (passed() ? P.sendReal : P.seeWhat),
      async enter(ctx) {
        const c = checks();
        const m = allowMethods();
        light(null, passed() ? sentTags() : failTags());
        flow.active("browser");
        panel.innerHTML = `${label(P.browserCheck)}
          ${row(c.origin, c.origin ? (allowOrigin() === "*" ? P.originStar : P.originNames) : P.noOrigin)}
          ${row(c.methods, c.methods ? P.methodsPut : m ? P.methodsNoPut(m) : P.noMethods, 500)}
          ${row(c.headers, c.headers ? P.headersOk : P.noHeaders, 1000)}`;
        await ctx.wait(1600);
      },
    },
    {
      pending: () => (passed() ? P.sendingPut : P.stopping),
      caption: () => (passed() ? P.goesThrough : P.blockedBefore),
      button: () => (passed() ? P.startOver : P.changeHeaders),
      async enter(ctx) {
        flow.active("browser");
        if (!passed()) {
          light(null, failTags());
          panel.innerHTML = `${label(P.console)}<p class="console" style="margin-top:0">${esc(blockedBy(URL_PUT, firstFailure()))}</p>
            ${row(false, P.neverLeft, 400)}`;
          await ctx.wait(1000);
          return;
        }
        light("put", "real");
        panel.innerHTML = `${label(P.request, ` <b>PUT /notes/1</b>`)}${msg(["PUT /notes/1 HTTP/1.1", "Host: api.test", `Origin: ${PAGE}`, "Content-Type: application/json", "", '{"text":"hi"}'])}`;
        await flow.move(ctx, "browser", "api", "PUT", "token");
        flow.active("api");
        panel.innerHTML = `${label(P.response)}${msg(["HTTP/1.1 200 OK", [`Access-Control-Allow-Origin: ${PAGE}`, "add"], "Content-Type: application/json", "", '{"id":1,"text":"hi"}'])}`;
        await flow.move(ctx, "api", "browser", "200 OK", "ok");
        flow.active("browser");
        panel.insertAdjacentHTML("beforeend", row(true, P.saved));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 04 Cookies ---------- */
{
  const modeEl = byId("cred-mode");
  const originEl = byId("cred-origin");
  const allowEl = byId("cred-allow");
  const requestEl = byId("cred-request");
  const responseEl = byId("cred-response");
  const status = byId("cred-status");
  const state = { mode: "omit", origin: "star", allow: "none" };
  let first = true;

  function paint() {
    const include = state.mode === "include";
    const acao = state.origin === "star" ? "*" : PAGE;
    requestEl.innerHTML = msg(["GET /me HTTP/1.1", "Host: api.test", `Origin: ${PAGE}`, include ? ["Cookie: session=7f3a9c", "hl"] : [T.msg.noCookie, "miss"]]);
    responseEl.innerHTML = msg([
      "HTTP/1.1 200 OK",
      [`Access-Control-Allow-Origin: ${acao}`, include && acao === "*" ? "hl" : "add"],
      state.allow === "true" ? ["Access-Control-Allow-Credentials: true", "add"] : [`Access-Control-Allow-Credentials: ${T.msg.missing}`, "miss"],
      "Content-Type: application/json",
    ]);

    let ok = true;
    let text = T.cookies.allowedNoCookie;
    let tags: string[] = [];
    if (include && acao === "*") {
      ok = false;
      text = T.cookies.starBlocked;
      tags = ["exact"];
    } else if (include && state.allow !== "true") {
      ok = false;
      text = T.cookies.credsBlocked;
      tags = ["creds"];
    } else if (include) {
      text = T.cookies.allowedCookie;
      tags = ["exact", "creds"];
    }
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(ok ? "check" : "x")}${text}`;
    lightCode("creds-page", include ? "include" : null);
    lightCode("creds-server", tags.length ? tags : null);
    if (!first) flash(status);
    first = false;
  }

  const bind = (el: HTMLElement, key: keyof typeof state) =>
    el.addEventListener("valuechange", (e) => {
      state[key] = valueOf(e) ?? state[key];
      paint();
    });
  bind(modeEl, "mode");
  bind(originEl, "origin");
  bind(allowEl, "allow");
  paint();
}
