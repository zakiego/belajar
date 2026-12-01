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
import { ITEMS, ORIGIN, addSource, evaluate, parsePolicy, randomNonce, sha256b64, type Item, type Reason, type Verdict } from "./csp";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;

// Why a script ran or was blocked, in words.
function why(v: Verdict, item: Item) {
  const V = T.verdict;
  const text: Record<Reason, string> = {
    noPolicy: V.noPolicy,
    source: V.source(v.token ?? ""),
    nonce: V.nonce,
    hash: V.hash,
    unsafeInline: V.unsafeInline,
    notListed: V.notListed(item.src ? new URL(item.src).host : ""),
    strictDynamic: V.strictDynamic,
    noNonce: V.noNonce,
    inlineIgnored: V.inlineIgnored,
    handlerNonce: V.handlerNonce,
    handlerInline: V.handlerInline,
  };
  return text[v.reason];
}

/* ---------- 01 A policy blocks an injected script ---------- */
{
  const root = byId("flow-csp");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { nonce: "" };
  const light = (tag: string | string[] | null) => {
    lightCode("csp-server", tag);
    lightCode("csp-page", tag);
  };
  const policyText = () => `script-src 'self' 'nonce-${state.nonce}'; report-to csp`;
  const items = (): Item[] =>
    ITEMS.filter((i) => i.id !== "cdn").map((i) =>
      i.id === "init" ? { ...i, nonce: state.nonce, html: `<script nonce="${state.nonce}">initComments()</script>` } : i,
    );
  const stored = `<script>steal()</script>\n<img src="x" onerror="steal()">\n<script src="https://evil.test/x.js"></script>`;
  const nonceHl = () => `<span class="ok">${esc(state.nonce)}</span>`;

  const steps: Step[] = [
    {
      caption: T.flow.start,
      button: T.flow.request,
      enter() {
        light(null);
        flow.active("server");
        panel.innerHTML = `${label(T.flow.stored, ` <b>comments #7</b>`)}<pre class="csp-wire"><span class="bad">${esc(stored)}</span></pre>`;
      },
    },
    {
      pending: T.flow.requesting,
      caption: T.flow.nonce,
      button: T.flow.send,
      async enter(ctx) {
        light("nonce");
        flow.active("browser");
        panel.innerHTML = `${label(T.flow.response)}<pre class="csp-wire">GET /post/42 HTTP/1.1\nHost: blog.test</pre>`;
        await flow.move(ctx, "browser", "server", "GET /post/42");
        flow.active("server");
        state.nonce = randomNonce();
        panel.innerHTML = `${label(T.flow.newNonce)}<p class="csp-nonce reveal">${esc(state.nonce)}</p>`;
      },
    },
    {
      pending: T.flow.sending,
      caption: T.flow.header,
      button: T.flow.run,
      async enter(ctx) {
        light("header");
        flow.active("server");
        panel.innerHTML = `${label(T.flow.response)}<pre class="csp-wire">HTTP/1.1 200 OK
<span class="hl">Content-Security-Policy: script-src 'self' 'nonce-${nonceHl()}'; report-to csp</span>
Reporting-Endpoints: csp="/csp-report"

&lt;script src="/app.js"&gt;&lt;/script&gt;
&lt;script nonce="${nonceHl()}"&gt;initComments()&lt;/script&gt;
<span class="bad">${esc(stored)}</span></pre>`;
        await flow.move(ctx, "server", "browser", "200 + CSP", "token");
        flow.active("browser");
      },
    },
    {
      pending: T.flow.checking,
      caption: T.flow.checked,
      button: T.flow.report,
      async enter(ctx) {
        light(["run", "block"]);
        flow.active("browser");
        const policy = parsePolicy(policyText());
        panel.innerHTML = label(T.flow.browserRuns, ` <b>script-src 'self' 'nonce-…'</b>`);
        for (const item of items()) {
          await ctx.wait(500);
          const v = evaluate(policy, item);
          panel.insertAdjacentHTML(
            "beforeend",
            `<div class="check-row csp-row ${v.allowed ? "ok" : "bad"} reveal">${svg(v.allowed ? "check" : "x")}<span><code>${esc(item.html)}</code><span class="csp-why">${why(v, item)}</span></span></div>`,
          );
        }
      },
    },
    {
      pending: T.flow.reporting,
      caption: T.flow.reported,
      button: T.flow.startOver,
      async enter(ctx) {
        light("report");
        flow.active("browser");
        const directive = `"script-src 'self' 'nonce-…'"`;
        const lines = [`${T.flow.refusedInline}: ${directive}`, `${T.flow.refusedHandler}: ${directive}`, `${T.flow.refusedSrc("https://evil.test/x.js")}: ${directive}`];
        panel.innerHTML = `${label(T.flow.console)}<div class="csp-console">${lines.map((l, i) => `<p class="reveal" style="--d:${i * 200}ms">${svg("x")}<span>${esc(l)}</span></p>`).join("")}</div>`;
        await ctx.wait(800);
        await flow.move(ctx, "browser", "server", "csp-violation", "bad");
        flow.active("server");
        const report = {
          type: "csp-violation",
          url: `${ORIGIN}/post/42`,
          documentURL: `${ORIGIN}/post/42`,
          blockedURL: "inline",
          effectiveDirective: "script-src-elem",
          disposition: "enforce",
        };
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.flow.reportBody)}<pre class="json">${jsonHtml(report, "blockedURL")}</pre></div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Write a script-src ---------- */
{
  const input = byId("p-input") as HTMLInputElement;
  const headerName = byId("p-header-name");
  const list = byId("p-items");
  const status = byId("p-status");
  const hashes: Record<string, string> = {};
  let reportOnly = false;
  let last = "";

  const tagsFor: Record<Reason, string[]> = {
    noPolicy: ["fallback", "none"],
    nonce: ["fallback", "nonce"],
    hash: ["fallback"],
    source: ["fallback", "src"],
    notListed: ["fallback", "src"],
    strictDynamic: ["fallback", "src"],
    inlineIgnored: ["fallback", "ignored"],
    handlerNonce: ["fallback", "ignored"],
    unsafeInline: ["fallback", "inline"],
    noNonce: ["fallback", "inline"],
    handlerInline: ["fallback", "inline"],
  };

  function paint() {
    const policy = parsePolicy(input.value);
    headerName.textContent = reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
    let mineRan = 0;
    let badRan = 0;
    const tags = new Set<string>();
    list.innerHTML = ITEMS.map((item) => {
      const v = evaluate(policy, item, hashes);
      const runs = v.allowed || reportOnly;
      if (runs && item.mine) mineRan++;
      if (runs && !item.mine) badRan++;
      tagsFor[v.reason].forEach((t) => tags.add(t));
      const state = v.allowed ? "ran" : reportOnly ? "reported" : "blocked";
      const word = v.allowed ? T.verdict.ran : reportOnly ? T.verdict.reported : T.verdict.blocked;
      const icon = v.allowed ? "check" : reportOnly ? "warning" : "x";
      return `<li class="csp-item ${state}">
        <span class="csp-tag ${item.mine ? "mine" : "bad"}">${item.mine ? T.page.yours : T.page.injected}</span>
        <code>${esc(item.html)}</code>
        <span class="csp-state">${svg(icon)}${word}</span>
        <span class="csp-why">${why(v, item)}${v.directive ? ` · ${T.verdict.from(v.directive)}` : ""}</span>
      </li>`;
    }).join("");

    const good = mineRan === 3 && badRan === 0;
    status.className = `status ${good ? "ok" : reportOnly ? "warn" : "bad"}`;
    status.innerHTML = good
      ? `${svg("shield")}${T.verdict.safe}`
      : reportOnly && input.value.trim()
        ? `${svg("warning")}${T.verdict.reportOnly}`
        : `${svg(badRan ? "warning" : "x")}${T.verdict.summary(mineRan, badRan)}`;

    const key = [...tags].join();
    if (key !== last) {
      lightCode("csp-engine", [...tags]);
      last = key;
    }
  }

  input.addEventListener("input", () => {
    paint();
    flash(list);
  });
  document.querySelectorAll<HTMLElement>("#policy [data-source]").forEach((b) => {
    b.addEventListener("action", () => {
      input.value = addSource(input.value, b.dataset.source!);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    });
  });
  byId("p-mode").addEventListener("valuechange", (e) => {
    reportOnly = segValue(e) === "report";
    paint();
  });
  paint();
  // Hashes of the inline bodies, so a pasted 'sha256-…' source matches like it would in a browser.
  Promise.all(ITEMS.filter((i) => i.body).map(async (i) => (hashes[i.id] = await sha256b64(i.body!)))).then(paint);
}

/* ---------- 03 Why the nonce changes ---------- */
{
  const attackerEl = byId("n-attacker");
  const commentEl = byId("n-comment");
  const victimEl = byId("n-victim");
  const visits = byId("n-visits");
  const status = byId("n-status");
  const fixedNonce = randomNonce();
  let fixed = false;
  let attacker = "";
  let victim = "";

  function roll() {
    attacker = fixed ? fixedNonce : randomNonce();
    victim = fixed ? fixedNonce : randomNonce();
  }

  function paint() {
    const same = attacker === victim;
    const mark = (n: string) => `<span class="${same ? "bad" : "ok"}">${esc(n)}</span>`;
    attackerEl.innerHTML = `script-src 'nonce-${mark(attacker)}'`;
    commentEl.innerHTML = `<span class="bad">&lt;script nonce="${esc(attacker)}"&gt;steal()&lt;/script&gt;</span>`;
    victimEl.innerHTML = `script-src 'nonce-${mark(victim)}'`;
    const item: Item = { id: "inj", kind: "inline", html: "", mine: false, nonce: attacker, body: "steal()" };
    const v = evaluate(parsePolicy(`script-src 'nonce-${victim}'`), item);
    status.className = `status ${v.allowed ? "bad" : "ok"}`;
    status.innerHTML = v.allowed ? `${svg("x")}${T.nonce.sameRuns}` : `${svg("check")}${T.nonce.freshBlocked}`;
    lightCode("csp-nonce", fixed ? "fixed" : "fresh");
  }

  byId("n-mode").addEventListener("valuechange", (e) => {
    fixed = segValue(e) === "fixed";
    roll();
    paint();
    flash(visits);
  });
  byId("n-reload").addEventListener("action", () => {
    roll();
    paint();
    flash(visits);
  });
  roll();
  paint();
}
