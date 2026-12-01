import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import { closeTab, deploy, handle, openTab, reloadTabs, startLife, type Life, type LifeEvent, type Net, type Strategy, type Trace } from "./worker";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string, d = 0) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms">${svg(icon)}<span>${text}</span></div>`;

/* ---------- 01 Install, activate, intercept ---------- */
{
  const root = byId("flow-sw");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const SHELL = ["/", "/app.css", "/app.js"];
  const light = (tag: string | null) => {
    lightCode("sw", tag);
    lightCode("flow-strategies", tag);
  };
  const dimNet = (on: boolean) => flow.node("net").toggleAttribute("data-dim", on);

  const state = (status: string, controls: boolean, cached: string[] | null) =>
    `${label(F.worker)}<div class="compare" style="margin-top:0">
      <div><span class="lab">${F.status}</span><span class="val">${status}</span></div>
      <div><span class="lab">${F.controls}</span><span class="val ${controls ? "sw-yes" : "sw-muted"}">${controls ? F.yes : F.no}</span></div>
      <div><span class="lab">${F.cached}</span><span class="val">${cached ? cached.map((f) => `<span class="sw-file">${esc(f)}</span>`).join(" ") : `<span class="sw-muted">${T.strategy.empty}</span>`}</span></div>
    </div>`;
  const wire = (text: string) => `<pre class="sw-wire">${esc(text)}</pre>`;
  const news = `{ "version": 7, "items": 12 }`;

  const steps: Step[] = [
    {
      caption: F.start,
      button: F.register,
      enter() {
        light(null);
        dimNet(false);
        flow.active("page");
        panel.innerHTML = state(`<span class="sw-muted">${F.notInstalled}</span>`, false, null);
      },
    },
    {
      pending: F.registering,
      caption: F.installed,
      button: F.activate,
      async enter(ctx) {
        light("register");
        dimNet(false);
        flow.active("page");
        panel.innerHTML = state(`<span class="sw-muted">${F.notInstalled}</span>`, false, null);
        await flow.move(ctx, "page", "sw", "register('/sw.js')");
        flow.active("sw");
        light("install");
        panel.innerHTML = state("installing", false, null);
        await flow.move(ctx, "sw", "net", `GET ×${SHELL.length}`);
        flow.active("net");
        await flow.move(ctx, "net", "cache", `200 ×${SHELL.length}`, "ok");
        flow.active("cache");
        panel.innerHTML = `${state("installed", false, SHELL)}${row(true, "archive", `${F.precached}: ${F.files(SHELL.length)}`)}`;
      },
    },
    {
      pending: F.activating,
      caption: F.activated,
      button: F.fetchCss,
      async enter(ctx) {
        light("activate");
        dimNet(false);
        flow.active("sw");
        panel.innerHTML = state("activating", false, SHELL);
        await ctx.wait(600);
        panel.innerHTML = `${state("activated", true, SHELL)}${row(true, "x", F.deleted)}${row(true, "check", F.claimed, 300)}`;
        flow.active(["page", "sw"]);
      },
    },
    {
      pending: F.fetching,
      caption: F.cacheHit,
      button: F.fetchApi,
      async enter(ctx) {
        light("hit");
        dimNet(true);
        flow.active("page");
        panel.innerHTML = `${label("fetch")}${wire("GET /app.css")}`;
        await flow.move(ctx, "page", "sw", "GET /app.css");
        flow.active("sw");
        await flow.move(ctx, "sw", "cache", "caches.match()");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.hit));
        await flow.move(ctx, "cache", "page", "200 · cache", "ok");
        flow.active("page");
      },
    },
    {
      pending: F.fetching,
      caption: F.netFirst,
      button: F.goOffline,
      async enter(ctx) {
        light("net");
        dimNet(false);
        flow.active("page");
        panel.innerHTML = `${label("fetch")}${wire("GET /api/news")}`;
        await flow.move(ctx, "page", "sw", "GET /api/news");
        flow.active("sw");
        await flow.move(ctx, "sw", "net", "fetch()");
        flow.active("net");
        await flow.move(ctx, "net", "page", "200 OK", "ok");
        flow.active("page");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:14px">${wire(news)}</div>${row(true, "archive", "cache.put('/api/news')", 200)}`);
      },
    },
    {
      pending: F.fetching,
      caption: F.offline,
      button: F.startOver,
      async enter(ctx) {
        light("offline");
        dimNet(true);
        flow.active("page");
        panel.innerHTML = `${label("fetch", ` <b>${T.page.offline}</b>`)}${wire("GET /api/news")}`;
        await flow.move(ctx, "page", "sw", "GET /api/news");
        flow.active("sw");
        await flow.move(ctx, "sw", "net", "fetch()", "bad");
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.failed));
        await flow.move(ctx, "cache", "page", "200 · cache", "ok");
        flow.active("page");
        panel.insertAdjacentHTML("beforeend", `${row(true, "archive", F.fromCache)}<div class="reveal" style="margin-top:14px">${wire(news)}</div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Caching strategies ---------- */
{
  const S = T.strategy;
  const hint = byId("sw-hint");
  const serverEl = byId("sw-server");
  const cacheEl = byId("sw-cache");
  const gotEl = byId("sw-got");
  const msEl = byId("sw-ms");
  const traceEl = byId("sw-trace");
  const status = byId("sw-status");
  const st = { strategy: "cache-first" as Strategy, net: "online" as Net, cache: null as number | null, server: 1 };
  const base: Record<Strategy, string> = { "cache-first": "cf", "network-first": "nf", swr: "swr", "network-only": "only" };
  const time = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);
  const ver = (v: number | null) => (v === null ? `<span class="sw-muted">${S.empty}</span>` : `v${v}`);

  function paintState() {
    serverEl.textContent = `v${st.server}`;
    cacheEl.innerHTML = ver(st.cache);
  }
  function idle(text = S.pick) {
    hint.textContent = S.hints[st.strategy];
    gotEl.innerHTML = msEl.innerHTML = `<span class="sw-muted">·</span>`;
    traceEl.innerHTML = "";
    status.className = "status";
    status.textContent = text;
    lightCode("strategies", base[st.strategy]);
    paintState();
  }

  const traceRow = (t: Trace, k: number) => {
    let ok = true;
    let icon: IconName = "arrow";
    let text = "";
    if (t.k === "match") {
      ok = t.hit !== null;
      icon = ok ? "check" : "x";
      text = S.match(t.hit);
    } else if (t.k === "fetch") {
      ok = t.got !== null;
      icon = ok ? "globe" : "x";
      text = S.fetch(ok, t.got, !!t.bg);
    } else if (t.k === "put") {
      icon = "archive";
      text = S.put(t.v, !!t.bg);
    } else {
      ok = t.from !== "error";
      text = S.respond(t.from, t.v);
    }
    return `<li class="reveal ${ok ? "ok" : "bad"}${t.k === "respond" ? " end" : ""}" style="--d:${k * 160}ms">${svg(icon)}<span>${esc(text)}</span></li>`;
  };

  function run() {
    const r = handle(st.strategy, st.net, st.cache, st.server);
    st.cache = r.cache;
    paintState();
    gotEl.innerHTML = r.got === null ? `<span class="sw-bad">${S.error}</span>` : `v${r.got}`;
    msEl.textContent = time(r.ms);
    traceEl.innerHTML = r.trace.map(traceRow).join("");
    [gotEl, msEl, cacheEl].forEach((el) => flash(el));

    let cls = "ok";
    let text: string;
    if (r.got === null) {
      cls = "bad";
      text = `${svg("x")}${st.strategy === "network-only" ? S.onlyFailed : S.failed}`;
    } else if (r.got < st.server) {
      cls = "warn";
      text = `${svg("clock")}${r.cache === st.server ? S.staleNext(r.got, st.server) : S.stale(r.got, st.server)}`;
    } else if (r.from === "network") {
      cls = st.net === "slow" ? "warn" : "ok";
      text = `${svg(st.net === "slow" ? "timer" : "check")}${S.fresh(time(r.ms))}${st.net === "slow" ? `, ${S.slowNote}` : ""}`;
    } else {
      text = `${svg("zap")}${S.freshCache(time(r.ms))}`;
    }
    status.className = `status sw-${cls} ${cls === "warn" ? "" : cls}`;
    status.innerHTML = text;
    lightCode("strategies", r.tags);
  }

  const pickVal = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
  byId("sw-strategy").addEventListener("valuechange", (e) => {
    st.strategy = (pickVal(e) ?? st.strategy) as Strategy;
    idle();
  });
  byId("sw-net").addEventListener("valuechange", (e) => {
    st.net = (pickVal(e) ?? st.net) as Net;
    idle();
  });
  byId("sw-fetch").addEventListener("action", run);
  byId("sw-publish").addEventListener("action", () => {
    st.server += 1;
    idle(S.published(st.server));
    flash(serverEl);
  });
  byId("sw-clear").addEventListener("action", () => {
    st.cache = null;
    idle(S.cleared);
    flash(cacheEl);
  });
  idle();
}

/* ---------- 03 Shipping a new worker ---------- */
{
  const L = T.life;
  const activeEl = byId("life-active");
  const waitingEl = byId("life-waiting");
  const tabsEl = byId("life-tabs");
  const status = byId("life-status");
  let s: Life = startLife();

  function render(e: LifeEvent | null, before: Life) {
    activeEl.textContent = `v${s.active}`;
    waitingEl.innerHTML = s.waiting === null ? `<span class="sw-muted">${L.idle}</span>` : `v${s.waiting}`;
    waitingEl.parentElement!.classList.toggle("on", s.waiting !== null);
    if (before.active !== s.active) flash(activeEl);
    if (before.waiting !== s.waiting) flash(waitingEl);
    tabsEl.innerHTML = s.tabs.length
      ? s.tabs.map((v, k) => `<span class="sw-tab${v < s.active || (s.waiting !== null && v < s.waiting) ? " old" : ""}${k >= before.tabs.length ? " reveal" : ""}">${svg("app-window")}Tab ${k + 1} · v${v}</span>`).join("")
      : `<span class="sw-muted">${L.noTabs}</span>`;

    if (!e) {
      status.className = "status";
      status.textContent = L.start;
      return;
    }
    const msg: Record<LifeEvent, () => string> = {
      waiting: () => L.waiting(s.waiting!, s.active),
      replaced: () => L.replaced(s.waiting!),
      activated: () => L.activated(s.active),
      skipped: () => L.skipped(s.active),
      opened: () => L.opened(s.active, s.waiting !== null),
      closed: () => L.closed(s.waiting),
      reloaded: () => L.reloaded(s.active),
      full: () => L.full,
      none: () => L.none,
    };
    const good = e === "activated" || e === "skipped";
    const warn = e === "waiting" || e === "replaced" || (e === "reloaded" && s.waiting !== null);
    status.className = `status ${good ? "ok" : warn ? "sw-warn" : ""}`;
    status.innerHTML = `${good ? svg("check") : warn ? svg("clock") : ""}${esc(msg[e]())}`;
  }

  function apply(fn: (l: Life) => { s: Life; e: LifeEvent }, tags: string | string[] | null = null) {
    const before = s;
    const out = fn(s);
    s = out.s;
    render(out.e, before);
    lightCode("update", tags);
  }

  byId("life-open").addEventListener("action", () => apply(openTab));
  byId("life-close").addEventListener("action", () => apply(closeTab));
  byId("life-reload").addEventListener("action", () => apply(reloadTabs));
  byId("life-deploy").addEventListener("action", () => apply(deploy, s.skip ? ["install", "skip"] : "install"));
  byId("life-skip").addEventListener("checkedchange", (e) => {
    s = { ...s, skip: !!(e as CustomEvent<{ value: boolean }>).detail.value };
    lightCode("update", s.skip ? "skip" : null);
  });
  render(null, s);
}
