import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label } from "../../kit/util";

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
  const request = () => msg(["GET /me HTTP/1.1", "Host: api.test", [`Origin: ${PAGE}`, "hl"]]);
  const response = (allow: boolean) =>
    msg([
      "HTTP/1.1 200 OK",
      allow ? [`Access-Control-Allow-Origin: ${PAGE}`, "add"] : ["Access-Control-Allow-Origin: (missing)", "miss"],
      "Content-Type: application/json",
      "",
      JSON.stringify(USER),
    ]);

  const steps: Step[] = [
    {
      caption: "A page on app.test wants data from api.test",
      button: "Call the API",
      enter() {
        light(null);
        flow.active("page");
        panel.innerHTML = `${label("Two origins", `<a href="#origin">What's an origin? ↓</a>`)}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">page</span><span class="val">${PAGE}</span></div>
            <div><span class="lab">API</span><span class="val">${API}/me</span></div>
          </div>
          <div class="check-row bad">${svg("x")}Different host, so this call is cross-origin</div>`;
      },
    },
    {
      pending: "Sending…",
      caption: "The browser adds an Origin header, so the server knows who's calling",
      button: "Server answers",
      async enter(ctx) {
        light("send");
        flow.active("page");
        panel.innerHTML = `${label("Request", ` <b>${API}/me</b>`)}${request()}`;
        await flow.move(ctx, "page", "browser", "fetch()");
        flow.active("browser");
        await flow.move(ctx, "browser", "api", "Origin: app.test", "token");
        flow.active("api");
      },
    },
    {
      pending: "Answering…",
      caption: "The server runs and answers 200 OK, with no CORS header",
      button: "Browser checks it",
      async enter(ctx) {
        light("handler");
        flow.active("api");
        panel.innerHTML = `${label("Response")}${response(false)}`;
        await flow.move(ctx, "api", "browser", "200 OK");
        flow.active("browser");
      },
    },
    {
      pending: "Checking…",
      caption: "No Allow-Origin header, so the browser hides the answer",
      button: "Fix the server",
      async enter(ctx) {
        light(["check", "blocked"]);
        flow.active("browser");
        panel.innerHTML = `${label("Browser check")}
          ${row(true, "The answer arrived: 200 OK")}
          ${row(false, "No Access-Control-Allow-Origin header", 500)}
          <p class="console reveal" style="--d:1100ms">${esc(blockedBy(`${API}/me`, "No 'Access-Control-Allow-Origin' header is present on the requested resource."))}</p>`;
        await ctx.wait(1500);
        await flow.move(ctx, "browser", "page", "TypeError", "bad");
        flow.active("page");
        panel.insertAdjacentHTML("beforeend", `<p class="note reveal">${svg("warning")}The server still ran. CORS guards reading the answer, not sending it</p>`);
      },
    },
    {
      caption: "The server adds one header that names the page's origin",
      button: "Call it again",
      enter() {
        light("allow");
        flow.active("api");
        panel.innerHTML = `${label("The new response")}${response(true)}`;
      },
    },
    {
      pending: "Calling again…",
      caption: "The header matches app.test, so the page gets the data",
      button: "Start over",
      async enter(ctx) {
        light("send");
        flow.active("browser");
        panel.innerHTML = `${label("Request", ` <b>${API}/me</b>`)}${request()}`;
        await flow.move(ctx, "browser", "api", "Origin: app.test", "token");
        flow.active("api");
        light("allow");
        panel.innerHTML = `${label("Response")}${response(true)}`;
        await flow.move(ctx, "api", "browser", "200 + Allow-Origin", "ok");
        flow.active("browser");
        light(["check", "pass"]);
        panel.insertAdjacentHTML("beforeend", row(true, `Allow-Origin is ${PAGE}, the page's origin`));
        await ctx.wait(900);
        await flow.move(ctx, "browser", "page", JSON.stringify(USER), "ok");
        flow.active("page");
        light(["pass", "read"]);
        panel.innerHTML = `${label("page.js reads", ` <b>user</b>`)}<pre class="json reveal">${jsonHtml(USER)}</pre>`;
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
  const NAMES: Record<Part, string> = { scheme: "scheme", host: "host", port: "port" };
  const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]);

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
    `<span></span><span class="head">this page</span><span class="head">your URL</span><span></span>` +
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
      partsEl.innerHTML = `<span class="empty">${raw ? "Start with https:// or http://" : "Write a URL above, or pick one"}</span>`;
      rowsEl.innerHTML = grid(null);
      status.className = raw ? "status bad" : "status";
      status.innerHTML = raw ? `${svg("x")}Not a URL yet` : "";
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
      ? `${svg("x")}Cross-origin: different ${list(diffs.map((k) => NAMES[k]))}. The server must allow it`
      : `${svg("check")}Same origin. No CORS needed`;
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
  const state = { origin: "none", methods: "none", headers: "none" };
  type Key = keyof typeof state;
  const OPTIONS: Record<Key, { label: string; items: [string, string][] }> = {
    origin: { label: "Allow-Origin", items: [["none", "not sent"], ["star", "*"], ["app", "https://app.test"]] },
    methods: { label: "Allow-Methods", items: [["none", "not sent"], ["get", "GET"], ["getput", "GET, PUT"]] },
    headers: { label: "Allow-Headers", items: [["none", "not sent"], ["ctype", "Content-Type"]] },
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
    if (!o && !m && !h) lines.push(["(no CORS headers)", "miss"]);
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
      caption: "Pick the headers the server sends back, then send a PUT",
      button: "Send the PUT",
      enter() {
        light("put", sentTags());
        flow.active("browser");
        panel.innerHTML = `${label("The server answers OPTIONS with")}<div class="cors-controls">${(Object.keys(state) as Key[]).map(control).join("")}</div>`;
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
      pending: "Asking first…",
      caption: "PUT with a JSON body isn't simple, so the browser asks first",
      button: "Server answers",
      async enter(ctx) {
        light(["method", "ctype"], "options");
        flow.active("browser");
        panel.innerHTML = `${label("Preflight", ` <b>OPTIONS /notes/1</b>`)}${msg([
          "OPTIONS /notes/1 HTTP/1.1",
          "Host: api.test",
          `Origin: ${PAGE}`,
          ["Access-Control-Request-Method: PUT", "hl"],
          ["Access-Control-Request-Headers: content-type", "hl"],
        ])}
          <p class="note">${svg("clock")}Your PUT waits in the browser until this comes back</p>`;
        await flow.move(ctx, "browser", "api", "OPTIONS", "token");
        flow.active("api");
      },
    },
    {
      pending: "Answering…",
      caption: "The server answers with the headers you picked",
      button: "Browser checks them",
      async enter(ctx) {
        light(null, ["options", ...sentTags()]);
        flow.active("api");
        panel.innerHTML = `${label("Preflight response")}${preflightResponse()}`;
        await flow.move(ctx, "api", "browser", "204", "token");
        flow.active("browser");
      },
    },
    {
      pending: "Checking…",
      caption: () => (passed() ? "All three pass, so the PUT can go" : "A check fails, so the PUT won't be sent"),
      button: () => (passed() ? "Send the real PUT" : "See what happens"),
      async enter(ctx) {
        const c = checks();
        const m = allowMethods();
        light(null, passed() ? sentTags() : failTags());
        flow.active("browser");
        panel.innerHTML = `${label("Browser check")}
          ${row(c.origin, c.origin ? `Allow-Origin ${allowOrigin() === "*" ? "is *" : "names app.test"}` : "No Allow-Origin header")}
          ${row(c.methods, c.methods ? "Allow-Methods includes PUT" : m ? `Allow-Methods is ${m}, no PUT` : "No Allow-Methods, so only GET, HEAD and POST", 500)}
          ${row(c.headers, c.headers ? "Allow-Headers includes Content-Type" : "No Allow-Headers, so no JSON Content-Type", 1000)}`;
        await ctx.wait(1600);
      },
    },
    {
      pending: () => (passed() ? "Sending the PUT…" : "Stopping…"),
      caption: () => (passed() ? "The real PUT goes through, and the page reads the answer" : "Blocked before it left. Start over and allow more"),
      button: () => (passed() ? "Start over" : "Change the headers"),
      async enter(ctx) {
        flow.active("browser");
        if (!passed()) {
          light(null, failTags());
          panel.innerHTML = `${label("Console")}<p class="console" style="margin-top:0">${esc(blockedBy(URL_PUT, firstFailure()))}</p>
            ${row(false, "The PUT never left the browser. The server never saw it", 400)}`;
          await ctx.wait(1000);
          return;
        }
        light("put", "real");
        panel.innerHTML = `${label("Request", ` <b>PUT /notes/1</b>`)}${msg(["PUT /notes/1 HTTP/1.1", "Host: api.test", `Origin: ${PAGE}`, "Content-Type: application/json", "", '{"text":"hi"}'])}`;
        await flow.move(ctx, "browser", "api", "PUT", "token");
        flow.active("api");
        panel.innerHTML = `${label("Response")}${msg(["HTTP/1.1 200 OK", [`Access-Control-Allow-Origin: ${PAGE}`, "add"], "Content-Type: application/json", "", '{"id":1,"text":"hi"}'])}`;
        await flow.move(ctx, "api", "browser", "200 OK", "ok");
        flow.active("browser");
        panel.insertAdjacentHTML("beforeend", row(true, "Saved. The page can read the answer"));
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
    requestEl.innerHTML = msg(["GET /me HTTP/1.1", "Host: api.test", `Origin: ${PAGE}`, include ? ["Cookie: session=7f3a9c", "hl"] : ["(no cookie)", "miss"]]);
    responseEl.innerHTML = msg([
      "HTTP/1.1 200 OK",
      [`Access-Control-Allow-Origin: ${acao}`, include && acao === "*" ? "hl" : "add"],
      state.allow === "true" ? ["Access-Control-Allow-Credentials: true", "add"] : ["Access-Control-Allow-Credentials: (missing)", "miss"],
      "Content-Type: application/json",
    ]);

    let ok = true;
    let text = "Allowed. No cookie went along, so * is fine";
    let tags: string[] = [];
    if (include && acao === "*") {
      ok = false;
      text = "Blocked: * isn't allowed when cookies go along";
      tags = ["exact"];
    } else if (include && state.allow !== "true") {
      ok = false;
      text = "Blocked: Allow-Credentials must be true";
      tags = ["creds"];
    } else if (include) {
      text = "Allowed. The cookie went along and the page reads the answer";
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
