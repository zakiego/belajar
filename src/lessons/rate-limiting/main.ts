import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

// One cell per token. A cell's fill grows from the bottom as the bucket refills.
const cellsInner = (tokens: number, cap: number) =>
  Array.from({ length: cap }, (_, k) => `<span class="tok" style="--f:${clamp01(tokens - k)}"><i></i></span>`).join("");
const cells = (tokens: number, cap: number) => `<div class="tokens" style="--n:${cap}">${cellsInner(tokens, cap)}</div>`;
function setCells(el: Element | null, tokens: number) {
  el?.querySelectorAll<HTMLElement>(".tok").forEach((t, k) => t.style.setProperty("--f", String(clamp01(tokens - k))));
}
const fmt = (t: number) => {
  const v = Math.floor(t * 10 + 1e-6) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
};
// A response as the client sees it: status line, then headers.
const headersHtml = (status: string, headers: [string, string | number][], bad = false) =>
  `<pre class="rl-headers"><span class="${bad ? "bad" : "ok"}">HTTP/1.1 ${esc(status)}</span>${headers.map(([k, v]) => `\n<span class="k">${esc(k)}:</span> ${esc(v)}`).join("")}</pre>`;

/* ---------- 01 Client, limiter, API ---------- */
{
  const root = byId("flow-limit");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const CAP = 3;
  type By = "key" | "ip";
  const state = { by: "key" as By };
  const ids: Record<By, string> = { key: "key:sk_live_7f3a", ip: "ip:203.0.113.7" };
  const hints: Record<By, string> = {
    key: T.limiter.keyHint,
    ip: T.limiter.ipHint,
  };
  const light = (tag: string | string[] | null) => {
    lightCode("client", tag);
    lightCode("limiter", tag);
  };
  const bucketView = (tokens: number) =>
    `${label(T.limiter.bucket, ` <b>${ids[state.by]}</b>`)}${cells(tokens, CAP)}<p class="tok-count" data-count>${T.limiter.tokens(tokens, CAP)}</p>`;
  const drain = (to: number) => {
    setCells(panel.querySelector(".tokens"), to);
    const c = panel.querySelector("[data-count]");
    if (c) c.textContent = T.limiter.tokens(to, CAP);
  };
  const okHeaders = (left: number): [string, number][] => [
    ["X-RateLimit-Limit", CAP],
    ["X-RateLimit-Remaining", left],
  ];

  const steps: Step[] = [
    {
      caption: T.limiter.passFirst,
      button: T.limiter.sendRequest,
      enter() {
        light("key");
        flow.active(null);
        panel.innerHTML = `
          <ui-field class="field">
            <ui-field-label>${T.limiter.limitBy}</ui-field-label>
            <ui-segmented-control default-value="${state.by}" data-by>
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="key">${T.limiter.apiKey}</ui-segmented-control-item>
              <ui-segmented-control-item value="ip">${T.limiter.ipAddress}</ui-segmented-control-item>
            </ui-segmented-control>
          </ui-field>
          <div class="compare" style="margin-top:20px">
            <div><span class="lab">${T.limiter.bucketKey}</span><span class="val" data-id>${ids[state.by]}</span></div>
            <div><span class="lab">${T.limiter.rule}</span><span class="val">${T.limiter.ruleValue}</span></div>
          </div>
          <p class="rl-hint" data-hint>${hints[state.by]}</p>`;
        panel.querySelector("[data-by]")!.addEventListener("valuechange", (e) => {
          state.by = ((e as CustomEvent<{ value: string | null }>).detail.value ?? state.by) as By;
          const id = panel.querySelector("[data-id]")!;
          id.textContent = ids[state.by];
          panel.querySelector("[data-hint]")!.textContent = hints[state.by];
          flash(id);
        });
      },
    },
    {
      pending: T.limiter.sending,
      caption: T.limiter.takesToken,
      button: T.limiter.passToApi,
      async enter(ctx) {
        light("send");
        flow.active("client");
        panel.innerHTML = bucketView(CAP);
        await flow.move(ctx, "client", "limiter", "GET /orders");
        flow.active("limiter");
        light(["key", "take"]);
        drain(CAP - 1);
        await ctx.wait(700);
      },
    },
    {
      pending: T.limiter.forwarding,
      caption: T.limiter.apiAnswers,
      button: T.limiter.sendTwoMore,
      async enter(ctx) {
        light("take");
        flow.active("limiter");
        panel.innerHTML = bucketView(CAP - 1);
        await flow.move(ctx, "limiter", "api", "GET /orders");
        flow.active("api");
        await flow.move(ctx, "api", "limiter", "200 OK", "ok");
        flow.active("limiter");
        light("headers");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.limiter.response)}${headersHtml("200 OK", okHeaders(CAP - 1))}</div>`);
        await flow.move(ctx, "limiter", "client", "200 OK", "ok");
        flow.active("client");
      },
    },
    {
      pending: T.limiter.sending,
      caption: T.limiter.twoMore,
      button: T.limiter.sendOneMore,
      async enter(ctx) {
        light("send");
        flow.active("client");
        panel.innerHTML = bucketView(CAP - 1);
        await flow.move(ctx, "client", "limiter", "GET ×2");
        flow.active("limiter");
        light(["take", "headers"]);
        drain(1);
        await ctx.wait(500);
        drain(0);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.limiter.lastResponse)}${headersHtml("200 OK", okHeaders(0))}</div>`);
        await ctx.wait(500);
        await flow.move(ctx, "limiter", "client", "200 ×2", "ok");
        flow.active("client");
      },
    },
    {
      pending: T.limiter.sending,
      caption: T.limiter.empty,
      button: T.limiter.waitRetry,
      async enter(ctx) {
        light("send");
        flow.active("client");
        panel.innerHTML = bucketView(0);
        await flow.move(ctx, "client", "limiter", "GET /orders");
        flow.active("limiter");
        light(["take", "reject"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${label(T.limiter.response)}${headersHtml("429 Too Many Requests", [["Retry-After", 1], ...okHeaders(0)], true)}</div>`,
        );
        await flow.move(ctx, "limiter", "client", "429", "bad");
        flow.active("client");
      },
    },
    {
      pending: T.limiter.waiting,
      caption: T.limiter.tokenBack,
      button: T.limiter.startOver,
      async enter(ctx) {
        light("reject");
        flow.active("client");
        const p = pipe([{ k: T.limiter.tokensKey, v: "0" }, { op: "1 s", icon: "timer", dur: 1000, color: "var(--green)" }, { k: T.limiter.tokensKey, v: "1" }]);
        panel.innerHTML = `${label("Retry-After: 1")}${p.html}`;
        await ctx.wait(p.end + 200);
        await flow.move(ctx, "client", "limiter", "GET /orders");
        flow.active("limiter");
        light(["take", "headers"]);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.limiter.bucket, ` <b>${ids[state.by]}</b>`)}${cells(0, CAP)}</div>`);
        await flow.move(ctx, "limiter", "api", "GET /orders");
        flow.active("api");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${T.limiter.allowed}</div>`);
      },
    },
  ];
  const r = runner(root, steps, {
    scene(i) {
      flow.node("api").toggleAttribute("data-dim", i === 4);
    },
  });
  r.go(0);
}

/* ---------- 02 Token bucket ---------- */
{
  const CAP = 10;
  const LOG_MAX = 8;
  const tokensEl = byId("tb-tokens");
  const countEl = byId("tb-count");
  const rateEl = byId("tb-rate-now");
  const status = byId("tb-status");
  const log = byId("tb-log");
  // Lazy refill: nothing runs between clicks. Each request first adds what the elapsed time earned.
  const b = { tokens: CAP, last: 0, rate: 1 };
  let n = 0;
  type Res = { n: number; ok: true; left: number } | { n: number; ok: false; retry: number };

  function settle(now: number) {
    if (b.last) b.tokens = Math.min(CAP, b.tokens + ((now - b.last) / 1000) * b.rate);
    b.last = now;
  }
  function take(now: number): Res {
    settle(now);
    n += 1;
    if (b.tokens >= 1) {
      b.tokens -= 1;
      return { n, ok: true, left: Math.floor(b.tokens + 1e-6) };
    }
    return { n, ok: false, retry: Math.ceil((1 - b.tokens) / b.rate) };
  }
  const row = (res: Res, k: number) =>
    `<li class="reveal" style="--d:${k * 50}ms"><span class="rl-n">#${res.n}</span>${
      res.ok ? `<span class="rl-st ok">200</span><span>${T.bucket.left(res.left)}</span>` : `<span class="rl-st bad">429</span><span>Retry-After: ${res.retry}</span>`
    }</li>`;

  function send(count: number) {
    const now = performance.now();
    const results = Array.from({ length: count }, () => take(now));
    setCells(tokensEl, b.tokens);
    countEl.textContent = `${fmt(b.tokens)} / ${CAP}`;
    log.insertAdjacentHTML("afterbegin", results.slice(-LOG_MAX).reverse().map(row).join(""));
    while (log.children.length > LOG_MAX) log.lastElementChild!.remove();

    const ok = results.filter((x) => x.ok).length;
    const bad = count - ok;
    const last = results[results.length - 1];
    if (count === 1) {
      status.className = `status ${last.ok ? "ok" : "bad"}`;
      status.innerHTML = last.ok ? `${svg("check")}200 OK` : `${svg("x")}429 Too Many Requests`;
    } else {
      status.className = `status ${bad ? "bad" : "ok"}`;
      status.innerHTML = `${svg(bad ? "x" : "check")}${ok} × 200, ${bad} × 429`;
    }
    lightCode("bucket", ["refill", ...(ok ? ["take"] : []), ...(bad ? ["reject"] : [])]);
  }

  tokensEl.innerHTML = cellsInner(CAP, CAP);
  status.className = "status";
  status.textContent = T.bucket.takeToken;
  byId("tb-one").addEventListener("action", () => send(1));
  byId("tb-ten").addEventListener("action", () => send(10));
  byId("tb-rate").addEventListener("valuechange", (e) => {
    const v = Number((e as CustomEvent<{ value: number }>).detail.value);
    // bank what the old rate earned so far, then switch
    if (b.last) settle(performance.now());
    b.rate = v;
    rateEl.textContent = T.bucket.rate(v);
    lightCode("bucket", "refill");
  });
}

/* ---------- 03 Fixed vs sliding window ---------- */
{
  const root = byId("flow-windows");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const tl = byId("tl");
  const dots = tl.querySelector<HTMLElement>(".tl-dots")!;
  const LIMIT = 5;
  const SPAN = 120;
  type Req = { t: number; ok: boolean };
  const light = (tag: string | string[] | null) => lightCode("windows", tag);
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const burst = (t: number, ok: boolean): Req[] => Array.from({ length: LIMIT }, () => ({ t, ok }));
  const A = burst(55, true);
  const B_OK = burst(65, true);
  const B_NO = burst(65, false);
  const C = burst(116, true);

  // Draws the timeline. Dots from index `fresh` on rise in, the older ones stay put.
  function draw(mode: "fixed" | "slide", now: number | null, reqs: Req[], fresh: number) {
    tl.classList.toggle("slide", mode === "slide");
    tl.classList.toggle("live", now !== null);
    if (now !== null) {
      tl.style.setProperty("--x", `${(now / SPAN) * 100}%`);
      tl.style.setProperty("--s", String((now - 60) / 60));
    }
    const rows = new Map<number, number>();
    dots.innerHTML = reqs
      .map((r, k) => {
        const row = rows.get(r.t) ?? 0;
        rows.set(r.t, row + 1);
        const rise = k >= fresh ? ` reveal" style="--d:${(k - fresh) * 120}ms;` : `" style="`;
        return `<span class="tl-dot${r.ok ? "" : " bad"}${rise}left:${(r.t / SPAN) * 100}%;bottom:${12 + row * 14}px"></span>`;
      })
      .join("");
  }
  const counter = (lab: string, count: number) =>
    `<div><span class="lab">${lab}</span><span class="val${count > LIMIT ? " bad" : ""}">${count} / ${LIMIT}</span></div>`;
  const fixedCounts = (reqs: Req[]) =>
    `<div class="compare rl-counters">${counter(W.range("0:00", "1:00"), reqs.filter((r) => r.ok && r.t < 60).length)}${counter(W.range("1:00", "2:00"), reqs.filter((r) => r.ok && r.t >= 60).length)}</div>`;
  const slideCount = (reqs: Req[], now: number) =>
    `<div class="compare rl-counters">${counter(W.range(clock(Math.max(0, now - 60)), clock(now)), reqs.filter((r) => r.ok && r.t > now - 60 && r.t <= now).length)}</div>`;
  const W = T.windows;
  const rise = (fresh: number) => 600 + (fresh - 1) * 120 + 200;

  const steps: Step[] = [
    {
      caption: W.rule,
      button: W.sendAt055,
      enter() {
        light(null);
        draw("fixed", null, [], 0);
        panel.innerHTML = `${label(W.fixed, ` <b>${W.newCounter}</b>`)}${fixedCounts([])}`;
      },
    },
    {
      pending: W.sending,
      caption: W.allFit,
      button: W.sendAt105,
      async enter(ctx) {
        light("fixed");
        draw("fixed", 55, A, 0);
        panel.innerHTML = `${label(W.fixed, ` <b>${W.at("0:55")}</b>`)}${fixedCounts(A)}`;
        await ctx.wait(rise(LIMIT));
      },
    },
    {
      pending: W.sending,
      caption: W.freshCounter,
      button: W.trySliding,
      async enter(ctx) {
        light("fixed");
        const reqs = [...A, ...B_OK];
        draw("fixed", 65, reqs, LIMIT);
        panel.innerHTML = `${label(W.fixed, ` <b>${W.at("1:05")}</b>`)}${fixedCounts(reqs)}`;
        await ctx.wait(rise(LIMIT));
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}${W.doubleLimit}</div>`);
      },
    },
    {
      pending: W.sending,
      caption: W.looksBack,
      button: W.sendAt156,
      async enter(ctx) {
        light(["slide", "slideno"]);
        const reqs = [...A, ...B_NO];
        draw("slide", 65, reqs, LIMIT);
        panel.innerHTML = `${label(W.sliding, ` <b>${W.at("1:05")}</b>`)}${slideCount(reqs, 65)}`;
        await ctx.wait(rise(LIMIT));
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${W.neverMore}</div>`);
      },
    },
    {
      pending: W.sending,
      caption: W.agedOut,
      button: W.startOver,
      async enter(ctx) {
        light(["slide", "slideok"]);
        const reqs = [...A, ...B_NO, ...C];
        draw("slide", 116, reqs, LIMIT * 2);
        panel.innerHTML = `${label(W.sliding, ` <b>${W.at("1:56")}</b>`)}${slideCount(reqs, 116)}`;
        await ctx.wait(rise(LIMIT));
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${W.notCounted}</div>`);
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}
