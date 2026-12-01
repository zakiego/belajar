import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { CITIES, EDGES, ORIGIN, fmt, km, nearest, rtt, type Place } from "./geo";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;

type Bar = { k: string; ms: number; cls?: string };
// Timing rows whose bars grow in one after another
const bars = (rows: Bar[], max: number) =>
  `<div class="cdn-bars">${rows
    .map(
      (r, i) =>
        `<div class="cdn-bar ${r.cls ?? ""} reveal" style="--d:${i * 250}ms"><span class="lab">${r.k}</span><span class="track"><i class="grow" style="--s:${Math.max(0.02, r.ms / max)}"></i></span><span class="ms">${fmt(r.ms)} ms</span></div>`,
    )
    .join("")}</div>`;

/* ---------- 01 Miss, then hit ---------- */
{
  const root = byId("flow-hit");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const you = CITIES.jakarta;
  const edge = EDGES[0];
  const H = T.hit;
  const TIME = { toEdge: rtt(you, edge), toOrigin: rtt(edge, ORIGIN), work: 15, lookup: 1 };
  const MISS = TIME.toEdge + TIME.toOrigin + TIME.work;
  const HIT = TIME.toEdge + TIME.lookup;
  const far = fmt(Math.round(km(edge, ORIGIN) / 100) * 100);
  const light = (tag: string | null) => {
    lightCode("edge", tag);
    lightCode("origin", tag);
  };
  const cache = (full: boolean) =>
    full
      ? `<div class="cdn-cache"><span class="mono">/logo.png</span><span class="cdn-meta">${H.maxAgeHour}</span></div>`
      : `<div class="cdn-cache empty"><span class="cdn-meta">${H.empty}</span></div>`;
  const lookup = (hit: boolean) =>
    pipe([
      { k: H.lookUp, v: "/logo.png" },
      { op: "cache", icon: "search", dur: 900, color: hit ? "var(--green)" : "var(--red)" },
      { k: H.result, v: hit ? "HIT" : "MISS", cls: hit ? "cdn-hit" : "cdn-miss" },
    ]);

  const steps: Step[] = [
    {
      caption: H.askCdn,
      button: H.requestIt,
      enter() {
        light(null);
        flow.active("you");
        panel.innerHTML = `${label(H.request)}<p class="mono" style="margin:0">GET https://cdn.shop.test/logo.png</p>
          <div style="margin-top:20px">${label(H.edgeCache, ` <b>Singapore</b>`)}${cache(false)}</div>`;
      },
    },
    {
      pending: H.askingEdge,
      caption: H.noCopy,
      button: H.goOrigin,
      async enter(ctx) {
        light("lookup");
        flow.active("you");
        panel.innerHTML = `${label(H.request)}<p class="mono" style="margin:0">GET https://cdn.shop.test/logo.png</p>`;
        await flow.move(ctx, "you", "edge", "GET /logo.png");
        flow.active("edge");
        const p = lookup(false);
        panel.innerHTML = `${label(H.edgeCache, ` <b>Singapore</b>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}${H.notInCache}</div>`);
      },
    },
    {
      pending: H.goingOrigin,
      caption: H.fetches(far),
      button: H.sendToYou,
      async enter(ctx) {
        light("miss");
        flow.active("edge");
        panel.innerHTML = `${label(H.edgeAsks)}<p class="mono" style="margin:0">GET /logo.png</p>`;
        await flow.move(ctx, "edge", "origin", "GET /logo.png");
        flow.active("origin");
        panel.innerHTML = `${label(H.originAnswers)}<pre class="json">${jsonHtml({
          status: 200,
          "content-type": "image/png",
          "cache-control": "public, max-age=3600",
        })}</pre>`;
        await flow.move(ctx, "origin", "edge", "200 logo.png", "ok");
        flow.active("edge");
        light("store");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:20px">${label(H.edgeCache, ` <b>Singapore</b>`)}${cache(true)}</div>`);
        await ctx.wait(600);
      },
    },
    {
      pending: H.sendingToYou,
      caption: H.waited(MISS),
      button: H.askAgain,
      async enter(ctx) {
        light("respond");
        flow.active("edge");
        panel.innerHTML = `${label(H.responseHeaders)}<pre class="json">${jsonHtml({ "x-cache": "MISS", age: 0 })}</pre>`;
        await flow.move(ctx, "edge", "you", "logo.png", "ok");
        flow.active("you");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div style="margin-top:20px">${label(H.whereTime)}${bars(
            [
              { k: H.youEdge, ms: TIME.toEdge },
              { k: H.edgeOrigin, ms: TIME.toOrigin, cls: "slow" },
              { k: H.originWork, ms: TIME.work },
            ],
            MISS,
          )}</div>`,
        );
        await ctx.wait(1200);
      },
    },
    {
      pending: H.askingEdge,
      caption: H.hasCopy(HIT),
      button: H.startOver,
      async enter(ctx) {
        light("hit");
        flow.active("you");
        panel.innerHTML = `${label(H.request)}<p class="mono" style="margin:0">GET https://cdn.shop.test/logo.png</p>`;
        await flow.move(ctx, "you", "edge", "GET /logo.png");
        flow.active("edge");
        const p = lookup(true);
        panel.innerHTML = `${label(H.edgeCache, ` <b>Singapore</b>`)}${p.html}`;
        await ctx.wait(p.end);
        await flow.move(ctx, "edge", "you", "logo.png", "ok");
        flow.active("you");
        panel.innerHTML = `${label(H.responseHeaders)}<pre class="json">${jsonHtml({ "x-cache": "HIT", age: 42 })}</pre>
          <div style="margin-top:20px">${label(H.sameFile)}${bars(
            [
              { k: H.first, ms: MISS, cls: "slow" },
              { k: H.second, ms: HIT, cls: "fast" },
            ],
            MISS,
          )}</div>`;
        await ctx.wait(1000);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${H.neverSaw}</div>`);
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      flow.node("origin").toggleAttribute("data-dim", i === 4);
    },
  }).go(0);
}

/* ---------- 02 Nearest edge ---------- */
{
  const picker = byId("city-input");
  const map = byId("city-map");
  const barsEl = byId("city-bars");
  const status = byId("city-status");
  const pt = (p: Place) => ({ x: p.lon + 180, y: 80 - p.lat });
  const o = pt(ORIGIN);

  map.innerHTML = `${EDGES.map((e) => {
    const { x, y } = pt(e);
    return `<circle class="cdn-dot" cx="${x}" cy="${y}" r="2" data-edge="${esc(e.name)}"/>`;
  }).join("")}
    <g data-route></g>
    <circle class="cdn-dot origin" cx="${o.x}" cy="${o.y}" r="3"/>
    <text class="cdn-map-label origin" x="${o.x}" y="${o.y - 7}" text-anchor="middle">${T.near.origin}</text>`;
  const route = map.querySelector("[data-route]")!;

  const row = (cls: string, name: string) =>
    `<div class="cdn-bar ${cls}"><span class="lab"><span data-name>${name}</span><small data-km></small></span><span class="track"><i data-bar></i></span><span class="ms" data-ms></span></div>`;
  barsEl.innerHTML = row("slow", T.near.originAt(ORIGIN.name)) + row("fast", T.near.nearestEdge);
  const [direct, viaEdge] = [...barsEl.children] as HTMLElement[];
  const MAX = 250;
  const setRow = (el: HTMLElement, name: string, dist: number, ms: number) => {
    el.querySelector("[data-name]")!.textContent = name;
    el.querySelector("[data-km]")!.textContent = `${fmt(dist)} km`;
    el.querySelector("[data-ms]")!.textContent = `${ms} ms`;
    el.querySelector<HTMLElement>("[data-bar]")!.style.transform = `scaleX(${Math.min(1, ms / MAX)})`;
  };

  function paint(key: string | null) {
    const you = key ? CITIES[key] : null;
    if (!you) {
      status.className = "status";
      status.textContent = T.near.pickCity;
      lightCode("nearest", null);
      return;
    }
    const edge = nearest(you);
    const toOrigin = rtt(you, ORIGIN);
    const toEdge = rtt(you, edge);
    const y = pt(you);
    const e = pt(edge);
    // Each line draws over a time that grows with its round trip
    const line = (to: { x: number; y: number }, cls: string, ms: number) =>
      `<path class="cdn-route ${cls}" d="M${y.x} ${y.y}L${to.x} ${to.y}" pathLength="1" style="--dur:${300 + ms * 6}ms"/>`;
    route.innerHTML = `${line(o, "slow", toOrigin)}${line(e, "fast", toEdge)}
      <circle class="cdn-dot you" cx="${y.x}" cy="${y.y}" r="3"/>
      <text class="cdn-map-label" x="${y.x}" y="${y.y + 12}" text-anchor="middle">${T.near.you}</text>
      <text class="cdn-map-label fast" x="${e.x}" y="${e.y - 7}" text-anchor="middle">${esc(edge.name)}</text>`;
    map.querySelectorAll<SVGElement>("[data-edge]").forEach((c) => c.classList.toggle("on", c.dataset.edge === edge.name));
    setRow(direct, T.near.originAt(ORIGIN.name), km(you, ORIGIN), toOrigin);
    setRow(viaEdge, T.near.edgeAt(edge.name), km(you, edge), toEdge);
    status.className = "status ok";
    status.innerHTML = `${svg("zap")}${T.near.pageLoad(4 * toEdge, fmt(4 * toOrigin))}`;
    lightCode("nearest", ["nearest", "rtt", "edge", "origin", "load"]);
  }

  picker.addEventListener("valuechange", (e) => paint((e as CustomEvent<{ value: string | null }>).detail.value));
  paint(null);
}

/* ---------- 03 max-age ---------- */
{
  const picker = byId("ttl-input");
  const slider = byId("ttl-slider");
  const track = byId("ttl-track");
  const clock = byId("ttl-now");
  const rows = byId("ttl-rows");
  const stats = byId("ttl-stats");
  const status = byId("ttl-status");
  const MAX = 90;
  const UPDATE = 5;
  const C = T.ttl;
  const TEXT = C.text;
  const pct = (min: number) => `${(Math.min(min, MAX) / MAX) * 100}%`;
  const dur = C.dur;
  let maxAge = 10;
  let now = 0;

  function paint(changed: "age" | "time" | null) {
    const fetchedAt = Math.floor(now / maxAge) * maxAge;
    const firstV2 = Math.ceil(UPDATE / maxAge) * maxAge;
    const originV = now >= UPDATE ? 2 : 1;
    const edgeV = fetchedAt >= UPDATE ? 2 : 1;
    const stale = originV !== edgeV;

    clock.innerHTML = `${now} <small>${C.min}</small>`;
    track.style.setProperty("--a", pct(UPDATE));
    track.style.setProperty("--b", pct(firstV2));
    rows.innerHTML = `
      <div><span class="lab">${C.originHas}</span><span class="val">v${originV} · ${TEXT[originV]}</span></div>
      <div><span class="lab">${C.edgeServes}</span><span class="val${stale ? " bad" : ""}">v${edgeV} · ${TEXT[edgeV]}</span></div>
      <div><span class="lab">${C.copyAge}</span><span class="val">${now - fetchedAt} ${C.min} <span class="cdn-meta">${C.of(dur(maxAge))}</span></span></div>`;
    stats.innerHTML = `
      <div><span class="lab">${C.trips}</span><span class="big">${60 / maxAge}<small>${C.perHour}</small></span></div>
      <div><span class="lab">${C.staleFor}</span><span class="big">${dur(maxAge)}</span></div>`;

    status.className = `status ${stale ? "bad" : "ok"}`;
    status.innerHTML =
      now < UPDATE
        ? `${svg("check")}${C.freshBoth}`
        : stale
          ? `${svg("x")}${C.stale(firstV2)}`
          : `${svg("check")}${C.fetched(firstV2)}`;

    if (changed === "age") {
      lightCode("ttl-origin", "header");
      lightCode("ttl-edge", null);
      flash(stats);
    } else if (changed === "time") {
      lightCode("ttl-origin", null);
      lightCode("ttl-edge", now > 0 && now === fetchedAt ? ["age", "expired"] : ["age", "fresh"]);
    }
  }

  picker.addEventListener("valuechange", (e) => {
    maxAge = Number((e as CustomEvent<{ value: string | null }>).detail.value ?? maxAge);
    paint("age");
  });
  slider.addEventListener("valuechange", (e) => {
    now = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint("time");
  });
  paint(null);
}

/* ---------- 04 Purge ---------- */
{
  const root = byId("flow-purge");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const P = T.purge;
  const OLD = T.ttl.text[1];
  const state = { text: "" };
  const light = (tag: string | null) => {
    lightCode("deploy", tag);
    lightCode("purge-edge", tag);
  };
  const quote = (s: string) => `"${short(s, 14)}"`;

  type Copy = "old" | "new" | "stale" | "empty";
  const card = (name: string, copy: Copy, meta: string) => {
    const body = copy === "empty" ? `<span class="cdn-meta">${P.noCopy}</span>` : esc(copy === "new" ? state.text : OLD);
    return `<div class="cdn-card ${copy}"><div class="panel-label">${name} <b>banner.txt</b></div><p class="cdn-card-body">${body}</p><p class="cdn-meta">${meta}</p></div>`;
  };
  const cards = (origin: Copy, edge: Copy, edgeMeta: string) =>
    `<div class="cdn-cards">${card(P.origin, origin, origin === "new" ? P.savedNow : P.liveFile)}${card(P.edge, edge, edgeMeta)}</div>`;
  const seen = (text: string, cacheStatus: "HIT" | "MISS", age: number) =>
    `${label(P.visitorSees)}<p class="cdn-banner">${esc(text)}</p><pre class="json" style="margin-top:12px">${jsonHtml({ "x-cache": cacheStatus, age })}</pre>`;
  const input = () => panel.querySelector("input");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: P.write,
      button: P.save,
      validate() {
        const el = input()!;
        const v = el.value.trim();
        el.setCustomValidity(v === OLD ? P.different : v ? "" : P.writeNew);
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active(null);
        panel.innerHTML = `${cards("old", "old", P.cached2)}
          <ui-field class="field" style="margin-top:20px"><ui-field-label>${P.newText}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.text)}" placeholder="${P.placeholder}" maxlength="40" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => {
          state.text = el.value.trim();
          el.setCustomValidity("");
        });
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      caption: P.originHas,
      button: P.visit,
      enter() {
        light("deploy");
        flow.active("origin");
        panel.innerHTML = cards("new", "stale", P.stale58);
        flash(panel.querySelector(".cdn-card.new .cdn-card-body"));
      },
    },
    {
      pending: P.askingEdge,
      caption: P.stillCopy,
      button: P.purgeIt,
      async enter(ctx) {
        light("stale");
        flow.active("you");
        panel.innerHTML = cards("new", "stale", P.stale58);
        await flow.move(ctx, "you", "edge", "GET /banner.txt");
        flow.active("edge");
        await flow.move(ctx, "edge", "you", quote(OLD), "bad");
        flow.active("you");
        panel.innerHTML = `${seen(OLD, "HIT", 120)}<div class="check-row bad reveal">${svg("x")}${P.oldText}</div>`;
      },
    },
    {
      pending: P.purging,
      caption: P.tellsEvery,
      button: P.visitAgain,
      async enter(ctx) {
        light("purge");
        flow.active("origin");
        panel.innerHTML = cards("new", "stale", P.stale58);
        await flow.move(ctx, "origin", "edge", "PURGE /banner.txt", "token");
        flow.active("edge");
        panel.innerHTML = `${cards("new", "empty", P.dropped)}<div class="check-row ok reveal">${svg("check")}${P.droppedEvery}</div>`;
      },
    },
    {
      pending: P.askingEdge,
      caption: P.miss,
      button: P.startOver,
      async enter(ctx) {
        light("refill");
        flow.active("you");
        panel.innerHTML = cards("new", "empty", P.dropped);
        await flow.move(ctx, "you", "edge", "GET /banner.txt");
        flow.active("edge");
        await flow.move(ctx, "edge", "origin", "GET /banner.txt");
        flow.active("origin");
        await flow.move(ctx, "origin", "edge", quote(state.text), "ok");
        flow.active("edge");
        panel.innerHTML = cards("new", "new", P.cachedNow);
        await flow.move(ctx, "edge", "you", quote(state.text), "ok");
        flow.active("you");
        panel.innerHTML = `${seen(state.text, "MISS", 0)}<div class="check-row ok reveal">${svg("check")}${P.nextHit}</div>`;
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
