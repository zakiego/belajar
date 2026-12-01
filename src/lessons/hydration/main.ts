import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import { PARTS, phaseAt, phases, shipped, ttiMs, type Device, type Phase, type Phases, type Strategy } from "./model";

const T = pick(copy);
const P = T.product;
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string, d = 0) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms">${svg(icon)}<span>${text}</span></div>`;

/* ---------- 01 HTML first, handlers later ---------- */
{
  const root = byId("flow-hydrate");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const light = (tag: string | null) => {
    lightCode("server", tag);
    lightCode("client", tag);
  };
  // What the visitor did, and what the page did about it
  const st = { shown: false, hydrated: false, clicks: 0, handled: 0, count: 0, last: "", serverTime: "" };

  const tally = () =>
    `<span>${F.clicks} <b>${st.clicks}</b></span><span>${F.handled} <b>${st.handled}</b></span>${st.last ? `<span class="hy-last ${st.last === F.gotClick ? "ok" : "bad"}">${st.last}</span>` : ""}`;

  function render(extra = "") {
    const body = st.shown
      ? `<div class="hy-name">${esc(P.name)}</div><div class="hy-price">${esc(P.price)}</div>
         <ui-button data-buy><button type="button" class="btn btn-primary hy-buy">${esc(P.add(st.count))}</button></ui-button>`
      : `<span class="hy-empty">${F.nothing}</span>`;
    panel.innerHTML = `${label(F.preview)}<div class="hy-page${st.hydrated ? " live" : ""}">${body}</div>
      <div class="hy-tally" data-tally>${tally()}</div><div data-extra>${extra}</div>`;
    panel.querySelector("[data-buy]")?.addEventListener("action", click);
  }
  function click() {
    st.clicks += 1;
    if (st.hydrated) {
      st.handled += 1;
      st.count += 1;
      panel.querySelector("[data-buy] button")!.textContent = P.add(st.count);
    }
    st.last = st.hydrated ? F.gotClick : F.lostClick;
    const el = panel.querySelector<HTMLElement>("[data-tally]")!;
    el.innerHTML = tally();
    flash(el.querySelector(".hy-last"));
  }
  const extra = () => panel.querySelector<HTMLElement>("[data-extra]")!;
  const set = (shown: boolean, hydrated: boolean) => {
    st.shown = shown;
    st.hydrated = hydrated;
  };

  const steps: Step[] = [
    {
      caption: F.start,
      button: F.loadPage,
      enter() {
        light(null);
        Object.assign(st, { clicks: 0, handled: 0, count: 0, last: "" });
        set(false, false);
        flow.active("browser");
        render();
      },
    },
    {
      pending: F.loading,
      caption: F.htmlIn,
      button: F.loadJs,
      async enter(ctx) {
        light("html");
        set(false, false);
        flow.active("browser");
        render();
        await flow.move(ctx, "browser", "server", "GET /product/42");
        flow.active("server");
        await flow.move(ctx, "server", "browser", "HTML · 14 KB", "ok");
        flow.active("browser");
        st.serverTime = new Date().toLocaleTimeString();
        set(true, false);
        render();
      },
    },
    {
      pending: F.downloading,
      caption: F.jsIn,
      button: F.hydrate,
      async enter(ctx) {
        light("js");
        set(true, false);
        flow.active("browser");
        render();
        await flow.move(ctx, "browser", "server", "GET /app.js");
        flow.active("server");
        await flow.move(ctx, "server", "browser", "app.js · 180 KB", "token");
        flow.active("browser");
      },
    },
    {
      pending: F.hydrating,
      caption: F.hydrated,
      button: F.showMismatch,
      async enter(ctx) {
        light("hydrate");
        set(true, false);
        flow.active("browser");
        render();
        const tags = ['<div id="root">', "<h1>", "<button>"];
        for (const [k, tag] of tags.entries()) {
          await ctx.wait(k ? 450 : 200);
          extra().insertAdjacentHTML("beforeend", row(true, "check", esc(F.matches(tag))));
        }
        await ctx.wait(450);
        // Same nodes, no re-render: the click handler starts counting from here
        st.hydrated = true;
        panel.querySelector(".hy-page")!.classList.add("live");
        extra().insertAdjacentHTML("beforeend", row(true, "mouse-pointer-click", F.attached) + row(true, "repeat", F.reused, 200));
      },
    },
    {
      pending: F.hydrating,
      caption: F.mismatch,
      button: F.startOver,
      async enter(ctx) {
        light("mismatch");
        set(true, false);
        render();
        await ctx.wait(500);
        const client = new Date().toLocaleTimeString();
        const server = st.serverTime || client;
        extra().innerHTML = `<div class="compare reveal" style="margin-top:16px">
            <div><span class="lab">${F.serverSaid}</span><span class="val">&lt;p&gt;${esc(server)}&lt;/p&gt;</span></div>
            <div><span class="lab">${F.clientSaid}</span><span class="val bad">&lt;p&gt;${esc(client)}&lt;/p&gt;</span></div>
          </div>${row(false, "warning", F.mismatchRow, 300)}`;
        await ctx.wait(600);
        st.hydrated = true;
        panel.querySelector(".hy-page")!.classList.add("live");
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Click while it loads ---------- */
{
  const L = T.load;
  const kbEl = byId("hy-kb");
  const progress = byId("hy-progress");
  const line = byId("hy-line");
  const phaseEl = byId("hy-phase");
  const body = byId("hy-body");
  const buyLabel = byId("hy-buy-label");
  const lostEl = byId("hy-lost");
  const handledEl = byId("hy-handled");
  const ttiEl = byId("hy-tti");
  const status = byId("hy-status");
  const st = { kb: 300, device: "phone" as Device };
  let p: Phases = phases(st.kb, st.device);
  let t0 = 0;
  let raf = 0;
  let phase: Phase | null = null; // null: not loaded yet
  let lost = 0;
  let handled = 0;

  const seg = (name: string) => progress.querySelector<HTMLElement>(`[data-seg="${name}"]`)!;
  function layout() {
    p = phases(st.kb, st.device);
    kbEl.textContent = `${st.kb} KB`;
    seg("html").style.width = `${(p.html / p.total) * 100}%`;
    seg("download").style.width = `${((p.download - p.html) / p.total) * 100}%`;
    seg("run").style.width = `${((p.run - p.download) / p.total) * 100}%`;
    ttiEl.textContent = L.s(p.total);
  }
  function counts() {
    lostEl.textContent = String(lost);
    handledEl.textContent = String(handled);
    buyLabel.textContent = P.add(handled);
  }
  function verdict() {
    const total = lost + handled;
    status.className = `status ${lost ? "bad" : total ? "ok" : ""}`;
    status.innerHTML = lost ? `${svg("x")}${L.lostSome(lost, total)}` : total ? `${svg("check")}${L.allGood(total)}` : L.noClicks;
  }
  function show(ph: Phase) {
    if (ph === phase) return;
    phase = ph;
    body.hidden = ph === "waiting";
    phaseEl.textContent = L.phases[ph];
    phaseEl.className = `hy-phase ${ph}`;
    lightCode("load", ph);
  }
  function idle() {
    cancelAnimationFrame(raf);
    phase = null;
    lost = handled = 0;
    counts();
    body.hidden = true;
    line.style.transform = "translateX(0%)";
    progress.classList.remove("live");
    phaseEl.textContent = "";
    status.className = "status";
    status.textContent = L.idle;
    lightCode("load", null);
  }
  function tick() {
    const t = performance.now() - t0;
    line.style.transform = `translateX(${Math.min(1, t / p.total) * 100}%)`;
    show(phaseAt(p, t));
    if (phase === "ready") {
      verdict();
      return;
    }
    raf = requestAnimationFrame(tick);
  }

  byId("hy-reload").addEventListener("action", () => {
    idle();
    layout();
    progress.classList.add("live");
    status.textContent = L.running;
    t0 = performance.now();
    tick();
  });
  byId("hy-buy").addEventListener("action", () => {
    if (phase === null || phase === "waiting") return;
    if (phase === "ready") handled += 1;
    else lost += 1;
    counts();
    flash(phase === "ready" ? handledEl : lostEl);
    if (phase === "ready") verdict();
  });
  byId("hy-device").addEventListener("valuechange", (e) => {
    st.device = ((e as CustomEvent<{ value: string | null }>).detail.value ?? st.device) as Device;
    idle();
    layout();
  });
  byId("hy-size").addEventListener("valuechange", (e) => {
    st.kb = Number((e as CustomEvent<{ value: number }>).detail.value);
    idle();
    layout();
  });
  idle();
  layout();
}

/* ---------- 03 Islands ---------- */
{
  const I = T.islands;
  const partsEl = byId("is-parts");
  const kbEl = byId("is-kb");
  const countEl = byId("is-count");
  const ttiEl = byId("is-tti");
  const status = byId("is-status");
  let strategy: Strategy = "full";
  const on = new Set(PARTS.filter((p) => p.interactive).map((p) => p.id));

  function paint() {
    const s = shipped(strategy, on);
    partsEl.classList.toggle("full", strategy === "full");
    partsEl.querySelectorAll<HTMLElement>(".hy-part").forEach((el) => el.classList.toggle("ships", s.parts.includes(el.dataset.part!)));
    kbEl.textContent = I.kb(s.kb);
    countEl.textContent = I.count(s.parts.length, PARTS.length);
    ttiEl.textContent = T.load.s(ttiMs(s.kb));
    [kbEl, ttiEl].forEach((el) => flash(el));

    const staticKb = PARTS.filter((p) => !s.parts.includes(p.id)).reduce((sum, p) => sum + p.kb, 0);
    if (strategy === "full") {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${I.full}`;
      lightCode("full", "full");
      lightCode("islands", null);
    } else {
      status.className = `status ${s.parts.length ? "ok" : ""}`;
      status.innerHTML = s.parts.length ? `${svg("check")}${I.islands(staticKb)}` : I.none;
      const tags = [...(s.parts.length ? ["island"] : []), ...(s.parts.length < PARTS.length ? ["static"] : [])];
      lightCode("islands", tags);
      lightCode("full", null);
    }
  }

  byId("is-mode").addEventListener("valuechange", (e) => {
    strategy = ((e as CustomEvent<{ value: string | null }>).detail.value ?? strategy) as Strategy;
    paint();
  });
  partsEl.querySelectorAll<HTMLElement>("ui-switch").forEach((sw) => {
    sw.addEventListener("checkedchange", (e) => {
      const id = sw.dataset.part!;
      if ((e as CustomEvent<{ value: boolean }>).detail.value) on.add(id);
      else on.delete(id);
      paint();
    });
  });
  paint();
}
