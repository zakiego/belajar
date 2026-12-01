import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { BODY, HOST, REASONS, bytes, classOf, handle, hasBody, requestText, responseText, type Method, type Why } from "./api";
import { copy } from "./copy";

const T = pick(copy);
const A = T.anatomy;
const byId = (id: string) => document.getElementById(id)!;

// Raw HTTP text, with the start line, header names and the body each in their own color.
function wireHtml(text: string, hl: string | null = null) {
  const [head, body = ""] = text.split("\n\n");
  const lines = head.split("\n").map((line, i) => {
    if (i === 0) return `<span class="start">${esc(line)}</span>`;
    const at = line.indexOf(":");
    const name = line.slice(0, at);
    const cls = name === hl ? " hl" : "";
    return `<span class="h${cls}"><span class="n">${esc(name)}</span>${esc(line.slice(at))}</span>`;
  });
  return `${lines.join("\n")}\n<span class="blank">⏎</span>\n${body ? `<span class="b">${esc(body)}</span>` : ""}`;
}

/* ---------- 01 One request, one response ---------- */
{
  const root = byId("flow-anatomy");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (wire: string | string[] | null, handler: string | string[] | null) => {
    lightCode("wire", wire);
    lightCode("handler", handler);
  };
  const len = bytes(BODY);
  const parts = `${label(A.requestLine)}<div class="hr-parts">
      <div class="pipe-box"><span class="k">${A.method}</span><span class="v">POST</span></div>
      <div class="pipe-box"><span class="k">${A.path}</span><span class="v">/notes</span></div>
      <div class="pipe-box"><span class="k">${A.version}</span><span class="v">HTTP/1.1</span></div>
    </div>`;
  const headers = [`Host: ${HOST}`, "Content-Type: application/json", `Content-Length: ${len}`];
  const headersHtml = (reveal: boolean) =>
    `<div class="${reveal ? "reveal" : ""}" style="margin-top:16px">${label(A.headers)}<pre class="hr-wire">${headers
      .map((h) => {
        const at = h.indexOf(":");
        return `<span class="h"><span class="n">${esc(h.slice(0, at))}</span>${esc(h.slice(at))}</span>`;
      })
      .join("\n")}</pre></div>`;
  const request = `POST /notes HTTP/1.1\n${headers.join("\n")}\n\n${BODY}`;
  const created = { id: 3, text: "buy eggs" };
  const response = responseText({ status: 201, why: "created", headers: [["Location", "/notes/3"]], body: JSON.stringify(created) });

  const steps: Step[] = [
    {
      caption: A.wants,
      button: A.addHeaders,
      enter() {
        light("line", null);
        flow.active("browser");
        panel.innerHTML = parts;
      },
    },
    {
      caption: A.headersCaption,
      button: A.addBody,
      enter() {
        light("headers", null);
        flow.active("browser");
        panel.innerHTML = parts + headersHtml(true);
      },
    },
    {
      caption: A.bodyCaption,
      button: A.send,
      enter() {
        light("body", null);
        flow.active("browser");
        panel.innerHTML = `${label(A.body)}<pre class="hr-wire">${wireHtml(request, "Content-Length")}</pre>
          <div class="check-row ok reveal">${svg("check")}<span>${A.lengthIs(len)}</span></div>`;
      },
    },
    {
      pending: A.sending,
      caption: A.serverReads,
      button: A.respond,
      async enter(ctx) {
        light(null, null);
        flow.active("browser");
        panel.innerHTML = `${label(A.body)}<pre class="hr-wire">${wireHtml(request)}</pre>`;
        await flow.move(ctx, "browser", "server", `POST /notes · ${bytes(request)} B`);
        flow.active("server");
        light(null, ["route", "parse"]);
        panel.innerHTML = `<div class="compare reveal" style="margin-top:0">
            <div><span class="lab">${A.handler}</span><span class="val">POST /notes → app.post("/notes")</span></div>
            <div><span class="lab">${A.parsed}</span><span class="val">{ text: "buy eggs" }</span></div>
          </div>`;
      },
    },
    {
      pending: A.responding,
      caption: A.responseCaption,
      button: A.startOver,
      async enter(ctx) {
        light(null, "status");
        flow.active("server");
        panel.innerHTML = `${label(T.page.response)}<pre class="hr-wire">${wireHtml(response, "Location")}</pre>`;
        await flow.move(ctx, "server", "browser", "201 Created", "ok");
        flow.active("browser");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}<span>${A.statusRow}</span></div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Send your own request ---------- */
{
  const methodPicker = byId("req-method");
  const pathInput = byId("req-path") as HTMLInputElement;
  const bodyInput = byId("req-body") as HTMLInputElement;
  const authSwitch = byId("req-auth");
  const reqOut = byId("req-out");
  const resOut = byId("res-out");
  const status = byId("req-status");
  const B = T.builder;
  let method: Method = "GET";
  let auth = false;
  let last = "";

  // Which lines of the server code ran for this outcome.
  const routeTags: Record<Why, string[]> = {
    list: ["list"], one: ["one"], created: ["created"], updated: ["updated"], deleted: ["deleted"],
    missing: ["missing"], noRoute: ["noRoute"], method: ["method"], auth: [], badJson: ["badJson"], noText: ["noText"],
  };

  function paint() {
    const path = pathInput.value.trim();
    const body = hasBody(method) ? bodyInput.value : "";
    bodyInput.disabled = !hasBody(method);
    reqOut.innerHTML = wireHtml(requestText(method, path || "…", body, auth));

    if (!path || !path.startsWith("/")) {
      resOut.innerHTML = `<span class="hr-muted">…</span>`;
      status.className = "status";
      status.textContent = !path ? B.typePath : B.slash;
      if (last) {
        lightCode("routes", null);
        lightCode("auth", null);
        last = "";
      }
      return;
    }
    const r = handle(method, path, body, auth);
    resOut.innerHTML = wireHtml(responseText(r));
    const good = r.status < 400;
    status.className = `status ${good ? "ok" : "bad"}`;
    status.innerHTML = `${svg(good ? "check" : "x")}${B.why[r.why]}${hasBody(method) ? "" : ` <span class="hr-muted">· ${B.noBody(method)}</span>`}`;

    const key = `${r.status}|${r.why}`;
    if (key !== last) {
      lightCode("routes", routeTags[r.why]);
      const authRan = method !== "GET" && !["noRoute", "method", "badJson"].includes(r.why);
      lightCode("auth", authRan ? (r.why === "auth" ? "auth" : "pass") : null);
      flash(resOut);
      last = key;
    }
  }

  methodPicker.addEventListener("valuechange", (e) => {
    method = ((e as CustomEvent<{ value: string | null }>).detail.value ?? method) as Method;
    paint();
  });
  authSwitch.addEventListener("checkedchange", (e) => {
    auth = !!(e as CustomEvent<{ value: boolean }>).detail.value;
    paint();
  });
  pathInput.addEventListener("input", paint);
  bodyInput.addEventListener("input", paint);
  paint();
}

/* ---------- 03 Read a status code ---------- */
{
  const input = byId("code-input") as HTMLInputElement;
  const classes = byId("code-classes");
  const line = byId("code-line");
  const meaning = byId("code-meaning");
  const klass = byId("code-class");
  const status = byId("code-status");
  const C = T.codes;
  let last = -1;

  function paint() {
    const text = input.value.trim();
    const n = /^\d{3}$/.test(text) ? Number(text) : NaN;
    const valid = n >= 100 && n <= 599;
    const k = valid ? classOf(n) : 0;
    classes.querySelectorAll<HTMLElement>("[data-k]").forEach((el) => el.toggleAttribute("data-on", Number(el.dataset.k) === k));

    if (!valid) {
      line.innerHTML = `<span class="hr-muted">HTTP/1.1 ···</span>`;
      meaning.textContent = klass.textContent = "-";
      const wrong = text.length === 3 || /\D/.test(text);
      status.className = wrong ? "status bad" : "status";
      status.innerHTML = wrong ? `${svg("x")}${C.invalid}` : C.type;
      if (last !== 0) lightCode("client", null);
      last = 0;
      return;
    }
    const known = n in REASONS;
    const fallback = k * 100;
    line.innerHTML = `HTTP/1.1 <span class="c${k}">${n}</span> ${known ? esc(REASONS[n]) : `<span class="hr-muted">${esc(REASONS[fallback])}?</span>`}`;
    meaning.textContent = known ? C.meanings[n] : C.unknown(fallback);
    klass.textContent = C.classes[k];
    status.className = `status ${k === 4 || k === 5 ? "bad" : "ok"}`;
    status.innerHTML = `${svg(k === 4 || k === 5 ? "warning" : "check")}${C.blame[k]}`;
    if (k !== last) {
      lightCode("client", k === 1 || k === 3 ? "1" : String(k));
      flash(line);
      last = k;
    }
  }

  input.addEventListener("input", paint);
  paint();
}
