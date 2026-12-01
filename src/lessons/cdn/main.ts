import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pipe } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { CITIES, EDGES, ORIGIN, fmt, km, nearest, rtt, type Place } from "./geo";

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
  const T = { toEdge: rtt(you, edge), toOrigin: rtt(edge, ORIGIN), work: 15, lookup: 1 };
  const MISS = T.toEdge + T.toOrigin + T.work;
  const HIT = T.toEdge + T.lookup;
  const far = fmt(Math.round(km(edge, ORIGIN) / 100) * 100);
  const light = (tag: string | null) => {
    lightCode("edge", tag);
    lightCode("origin", tag);
  };
  const cache = (full: boolean) =>
    full
      ? `<div class="cdn-cache"><span class="mono">/logo.png</span><span class="cdn-meta">24 KB · max-age 1 hour</span></div>`
      : `<div class="cdn-cache empty"><span class="cdn-meta">Empty</span></div>`;
  const lookup = (hit: boolean) =>
    pipe([
      { k: "look up", v: "/logo.png" },
      { op: "cache", icon: "search", dur: 900, color: hit ? "var(--green)" : "var(--red)" },
      { k: "result", v: hit ? "HIT" : "MISS", cls: hit ? "cdn-hit" : "cdn-miss" },
    ]);

  const steps: Step[] = [
    {
      caption: "You're in Jakarta. Ask the CDN for logo.png",
      button: "Request it",
      enter() {
        light(null);
        flow.active("you");
        panel.innerHTML = `${label("Request")}<p class="mono" style="margin:0">GET https://cdn.shop.test/logo.png</p>
          <div style="margin-top:20px">${label("Edge cache", ` <b>Singapore</b>`)}${cache(false)}</div>`;
      },
    },
    {
      pending: "Asking the edge…",
      caption: "The edge has no copy yet. That's a cache MISS",
      button: "Go to the origin",
      async enter(ctx) {
        light("lookup");
        flow.active("you");
        panel.innerHTML = `${label("Request")}<p class="mono" style="margin:0">GET https://cdn.shop.test/logo.png</p>`;
        await flow.move(ctx, "you", "edge", "GET /logo.png");
        flow.active("edge");
        const p = lookup(false);
        panel.innerHTML = `${label("Edge cache", ` <b>Singapore</b>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}Not in the cache</div>`);
      },
    },
    {
      pending: "Going to the origin…",
      caption: `The edge fetches it from Virginia, ${far} km away, and keeps a copy`,
      button: "Send it to you",
      async enter(ctx) {
        light("miss");
        flow.active("edge");
        panel.innerHTML = `${label("Edge asks the origin")}<p class="mono" style="margin:0">GET /logo.png</p>`;
        await flow.move(ctx, "edge", "origin", "GET /logo.png");
        flow.active("origin");
        panel.innerHTML = `${label("Origin answers")}<pre class="json">${jsonHtml({
          status: 200,
          "content-type": "image/png",
          "cache-control": "public, max-age=3600",
        })}</pre>`;
        await flow.move(ctx, "origin", "edge", "200 logo.png", "ok");
        flow.active("edge");
        light("store");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:20px">${label("Edge cache", ` <b>Singapore</b>`)}${cache(true)}</div>`);
        await ctx.wait(600);
      },
    },
    {
      pending: "Sending it to you…",
      caption: `You waited ${MISS} ms. Most of it was the trip to Virginia`,
      button: "Ask again",
      async enter(ctx) {
        light("respond");
        flow.active("edge");
        panel.innerHTML = `${label("Response headers")}<pre class="json">${jsonHtml({ "x-cache": "MISS", age: 0 })}</pre>`;
        await flow.move(ctx, "edge", "you", "logo.png", "ok");
        flow.active("you");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div style="margin-top:20px">${label("Where the time went")}${bars(
            [
              { k: "you ↔ edge", ms: T.toEdge },
              { k: "edge ↔ origin", ms: T.toOrigin, cls: "slow" },
              { k: "origin work", ms: T.work },
            ],
            MISS,
          )}</div>`,
        );
        await ctx.wait(1200);
      },
    },
    {
      pending: "Asking the edge…",
      caption: `The edge has a copy now. A HIT, in ${HIT} ms`,
      button: "Start over",
      async enter(ctx) {
        light("hit");
        flow.active("you");
        panel.innerHTML = `${label("Request")}<p class="mono" style="margin:0">GET https://cdn.shop.test/logo.png</p>`;
        await flow.move(ctx, "you", "edge", "GET /logo.png");
        flow.active("edge");
        const p = lookup(true);
        panel.innerHTML = `${label("Edge cache", ` <b>Singapore</b>`)}${p.html}`;
        await ctx.wait(p.end);
        await flow.move(ctx, "edge", "you", "logo.png", "ok");
        flow.active("you");
        panel.innerHTML = `${label("Response headers")}<pre class="json">${jsonHtml({ "x-cache": "HIT", age: 42 })}</pre>
          <div style="margin-top:20px">${label("Same file, two requests")}${bars(
            [
              { k: "1st, MISS", ms: MISS, cls: "slow" },
              { k: "2nd, HIT", ms: HIT, cls: "fast" },
            ],
            MISS,
          )}</div>`;
        await ctx.wait(1000);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}The origin never saw the second request</div>`);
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
    <text class="cdn-map-label origin" x="${o.x}" y="${o.y - 7}" text-anchor="middle">Origin</text>`;
  const route = map.querySelector("[data-route]")!;

  const row = (cls: string, name: string) =>
    `<div class="cdn-bar ${cls}"><span class="lab"><span data-name>${name}</span><small data-km></small></span><span class="track"><i data-bar></i></span><span class="ms" data-ms></span></div>`;
  barsEl.innerHTML = row("slow", `Origin, ${ORIGIN.name}`) + row("fast", "Nearest edge");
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
      status.textContent = "Pick a city to send a request";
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
      <text class="cdn-map-label" x="${y.x}" y="${y.y + 12}" text-anchor="middle">You</text>
      <text class="cdn-map-label fast" x="${e.x}" y="${e.y - 7}" text-anchor="middle">${esc(edge.name)}</text>`;
    map.querySelectorAll<SVGElement>("[data-edge]").forEach((c) => c.classList.toggle("on", c.dataset.edge === edge.name));
    setRow(direct, `Origin, ${ORIGIN.name}`, km(you, ORIGIN), toOrigin);
    setRow(viaEdge, `Edge, ${edge.name}`, km(you, edge), toEdge);
    status.className = "status ok";
    status.innerHTML = `${svg("zap")}Page load: ${4 * toEdge} ms via the edge, ${fmt(4 * toOrigin)} ms direct`;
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
  const TEXT = { 1: "Summer sale: 20% off", 2: "Winter sale: 30% off" } as const;
  const pct = (min: number) => `${(Math.min(min, MAX) / MAX) * 100}%`;
  const dur = (min: number) => (min >= 60 ? `${min / 60} hour` : `${min} min`);
  let maxAge = 10;
  let now = 0;

  function paint(changed: "age" | "time" | null) {
    const fetchedAt = Math.floor(now / maxAge) * maxAge;
    const firstV2 = Math.ceil(UPDATE / maxAge) * maxAge;
    const originV = now >= UPDATE ? 2 : 1;
    const edgeV = fetchedAt >= UPDATE ? 2 : 1;
    const stale = originV !== edgeV;

    clock.innerHTML = `${now} <small>min</small>`;
    track.style.setProperty("--a", pct(UPDATE));
    track.style.setProperty("--b", pct(firstV2));
    rows.innerHTML = `
      <div><span class="lab">origin has</span><span class="val">v${originV} · ${TEXT[originV]}</span></div>
      <div><span class="lab">edge serves</span><span class="val${stale ? " bad" : ""}">v${edgeV} · ${TEXT[edgeV]}</span></div>
      <div><span class="lab">copy age</span><span class="val">${now - fetchedAt} min <span class="cdn-meta">of ${dur(maxAge)}</span></span></div>`;
    stats.innerHTML = `
      <div><span class="lab">trips to origin</span><span class="big">${60 / maxAge}<small> per hour</small></span></div>
      <div><span class="lab">stale for up to</span><span class="big">${dur(maxAge)}</span></div>`;

    status.className = `status ${stale ? "bad" : "ok"}`;
    status.innerHTML =
      now < UPDATE
        ? `${svg("check")}Fresh. Both have v1`
        : stale
          ? `${svg("x")}Stale. The edge serves v1 until minute ${firstV2}`
          : `${svg("check")}Fresh. The edge fetched v2 at minute ${firstV2}`;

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
  const OLD = "Summer sale: 20% off";
  const state = { text: "" };
  const light = (tag: string | null) => {
    lightCode("deploy", tag);
    lightCode("purge-edge", tag);
  };
  const quote = (s: string) => `"${short(s, 14)}"`;

  type Copy = "old" | "new" | "stale" | "empty";
  const card = (name: string, copy: Copy, meta: string) => {
    const body = copy === "empty" ? `<span class="cdn-meta">No copy</span>` : esc(copy === "new" ? state.text : OLD);
    return `<div class="cdn-card ${copy}"><div class="panel-label">${name} <b>banner.txt</b></div><p class="cdn-card-body">${body}</p><p class="cdn-meta">${meta}</p></div>`;
  };
  const cards = (origin: Copy, edge: Copy, edgeMeta: string) =>
    `<div class="cdn-cards">${card("Origin", origin, origin === "new" ? "saved just now" : "the live file")}${card("Edge", edge, edgeMeta)}</div>`;
  const seen = (text: string, cacheStatus: "HIT" | "MISS", age: number) =>
    `${label("What the visitor sees")}<p class="cdn-banner">${esc(text)}</p><pre class="json" style="margin-top:12px">${jsonHtml({ "x-cache": cacheStatus, age })}</pre>`;
  const input = () => panel.querySelector("input");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "The edge has a copy of banner.txt. Write new text for it",
      button: "Save on the origin",
      validate() {
        const el = input()!;
        const v = el.value.trim();
        el.setCustomValidity(v === OLD ? "Write something different" : v ? "" : "Write the new banner text");
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active(null);
        panel.innerHTML = `${cards("old", "old", "cached 2 min ago · max-age 1 hour")}
          <ui-field class="field" style="margin-top:20px"><ui-field-label>New banner text</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.text)}" placeholder="Like: Winter sale" maxlength="40" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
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
      caption: "The origin has your text. The edge still has the old copy",
      button: "Visit the site",
      enter() {
        light("deploy");
        flow.active("origin");
        panel.innerHTML = cards("new", "stale", "stale · 58 min left on max-age");
        flash(panel.querySelector(".cdn-card.new .cdn-card-body"));
      },
    },
    {
      pending: "Asking the edge…",
      caption: "The edge still has a copy, so the visitor gets the old text",
      button: "Purge it",
      async enter(ctx) {
        light("stale");
        flow.active("you");
        panel.innerHTML = cards("new", "stale", "stale · 58 min left on max-age");
        await flow.move(ctx, "you", "edge", "GET /banner.txt");
        flow.active("edge");
        await flow.move(ctx, "edge", "you", quote(OLD), "bad");
        flow.active("you");
        panel.innerHTML = `${seen(OLD, "HIT", 120)}<div class="check-row bad reveal">${svg("x")}Old text for 58 more minutes, unless you purge</div>`;
      },
    },
    {
      pending: "Purging…",
      caption: "A purge tells every edge to drop its copy",
      button: "Visit again",
      async enter(ctx) {
        light("purge");
        flow.active("origin");
        panel.innerHTML = cards("new", "stale", "stale · 58 min left on max-age");
        await flow.move(ctx, "origin", "edge", "PURGE /banner.txt", "token");
        flow.active("edge");
        panel.innerHTML = `${cards("new", "empty", "dropped by the purge")}<div class="check-row ok reveal">${svg("check")}Copy dropped on every edge</div>`;
      },
    },
    {
      pending: "Asking the edge…",
      caption: "A MISS, so the edge fetches your text and keeps it",
      button: "Start over",
      async enter(ctx) {
        light("refill");
        flow.active("you");
        panel.innerHTML = cards("new", "empty", "dropped by the purge");
        await flow.move(ctx, "you", "edge", "GET /banner.txt");
        flow.active("edge");
        await flow.move(ctx, "edge", "origin", "GET /banner.txt");
        flow.active("origin");
        await flow.move(ctx, "origin", "edge", quote(state.text), "ok");
        flow.active("edge");
        panel.innerHTML = cards("new", "new", "cached just now");
        await flow.move(ctx, "edge", "you", quote(state.text), "ok");
        flow.active("you");
        panel.innerHTML = `${seen(state.text, "MISS", 0)}<div class="check-row ok reveal">${svg("check")}New text. The next visitor gets a HIT</div>`;
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
