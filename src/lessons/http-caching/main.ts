import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { CSS_V1, HEADER, SIZE, contentHash, decide, etagOf, type Directive } from "./cache";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const MAX_AGE = 60;

/* ---------- 01 Fetch, reuse, revalidate ---------- */
{
  const root = byId("flow-cache");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const etag = etagOf(CSS_V1);
  const light = (tag: string | null) => {
    lightCode("cache", tag);
    lightCode("server", tag);
  };
  const dimServer = (on: boolean) => flow.node("server").toggleAttribute("data-dim", on);

  // The cache entry for /app.css, `age` seconds after it was stored. null means nothing stored.
  const entry = (age: number | null, cls = "") => {
    if (age === null) {
      return `<div class="compare ${cls}" style="margin-top:0">
        <div><span class="lab">/app.css</span><span class="val hc-muted">${T.flow.notStored}</span></div>
      </div>`;
    }
    const fresh = age < MAX_AGE;
    return `<div class="compare ${cls}" style="margin-top:0">
      <div><span class="lab">etag</span><span class="val">${esc(etag)}</span></div>
      <div><span class="lab">age</span><span class="val">${age} s <span class="hc-muted">${T.flow.ofMaxAge(MAX_AGE)}</span></span></div>
      <div><span class="lab">${T.flow.state}</span><span class="val ${fresh ? "hc-fresh" : "hc-stale"}">${fresh ? T.flow.fresh : T.flow.stale}</span></div>
    </div>`;
  };
  const row = (ok: boolean, icon: IconName, text: string) =>
    `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;

  const steps: Step[] = [
    {
      caption: T.flow.needsCss,
      button: T.flow.requestCss,
      enter() {
        light(null);
        dimServer(false);
        flow.active("page");
        panel.innerHTML = `${label(T.flow.browserCache)}${entry(null)}`;
      },
    },
    {
      pending: T.flow.checkingCache,
      caption: T.flow.nothingStored,
      button: T.flow.sendFile,
      async enter(ctx) {
        light("miss");
        dimServer(false);
        flow.active("page");
        panel.innerHTML = `${label(T.flow.request)}<pre class="hc-wire">GET /app.css HTTP/1.1\nHost: shop.test</pre>`;
        await flow.move(ctx, "page", "cache", "GET /app.css");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", row(false, "x", T.flow.miss));
        await flow.move(ctx, "cache", "server", "GET /app.css");
        flow.active("server");
      },
    },
    {
      pending: T.flow.sending,
      caption: T.flow.comesBack,
      button: T.flow.ask30,
      async enter(ctx) {
        light("send");
        dimServer(false);
        flow.active("server");
        panel.innerHTML = `${label(T.flow.response)}<pre class="hc-wire">HTTP/1.1 200 OK\n<span class="hl">Cache-Control: max-age=60</span>\n<span class="hl">ETag: ${esc(etag)}</span>\nContent-Length: 48213</pre>`;
        await flow.move(ctx, "server", "cache", `200 · ${SIZE}`, "token");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.flow.storedInCache)}${entry(0)}</div>`);
        await flow.move(ctx, "cache", "page", "200 OK", "ok");
        flow.active("page");
      },
    },
    {
      pending: T.flow.checkingCache,
      caption: T.flow.stillFresh,
      button: T.flow.ask90,
      async enter(ctx) {
        light("fresh");
        dimServer(true);
        flow.active("page");
        panel.innerHTML = `${label(T.flow.browserCache, ` <b>${T.flow.later(30)}</b>`)}${entry(30)}`;
        await flow.move(ctx, "page", "cache", "GET /app.css");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", row(true, "check", T.flow.freshUnder));
        await flow.move(ctx, "cache", "page", T.flow.fromCache, "ok");
        flow.active("page");
        panel.insertAdjacentHTML("beforeend", row(true, "zap", T.flow.noRequest));
      },
    },
    {
      pending: T.flow.checkingCache,
      caption: T.flow.isStale,
      button: T.flow.serverChecks,
      async enter(ctx) {
        light("stale");
        dimServer(false);
        flow.active("page");
        panel.innerHTML = `${label(T.flow.browserCache, ` <b>${T.flow.later(90)}</b>`)}${entry(90)}`;
        await flow.move(ctx, "page", "cache", "GET /app.css");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", row(false, "clock", T.flow.stalePast));
        await flow.move(ctx, "cache", "server", `If-None-Match: ${etag}`, "token");
        flow.active("server");
      },
    },
    {
      pending: T.flow.comparing,
      caption: T.flow.sameEtag,
      button: T.flow.startOver,
      async enter(ctx) {
        light("304");
        dimServer(false);
        flow.active("server");
        panel.innerHTML = `${label(T.flow.server)}<div class="compare" style="margin-top:0">
            <div><span class="lab">${T.flow.askedFor}</span><span class="val">${esc(etag)}</span></div>
            <div><span class="lab">${T.flow.current}</span><span class="val">${esc(etag)}</span></div>
          </div>${row(true, "check", T.flow.match)}`;
        await ctx.wait(600);
        await flow.move(ctx, "server", "cache", "304 · 0 B", "ok");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.flow.browserCache, ` <b>${T.flow.freshAgain}</b>`)}${entry(0)}</div>`);
        await flow.move(ctx, "cache", "page", T.flow.fromCache, "ok");
        flow.active("page");
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Cache-Control rules ---------- */
{
  const picker = byId("cc-input");
  const changedPicker = byId("changed-input");
  const slider = byId("cc-slider");
  const track = byId("cc-track");
  const clock = byId("cc-now");
  const headerEl = byId("cc-header");
  const reqEl = byId("cc-req");
  const resEl = byId("cc-res");
  const bytesEl = byId("cc-bytes");
  const fileEl = byId("cc-file");
  const status = byId("cc-status");
  const MAX = 120;
  const etag = etagOf(CSS_V1);
  let directive: Directive = "max-age";
  let changed = false;
  let age = 0;
  let last = "";

  // Where the stale part of the clock starts, as a share of the track. 1 means it never goes stale.
  const freshUntil = (d: Directive) => (d === "max-age" ? MAX_AGE / MAX : d === "immutable" ? 1 : 0);

  function paint() {
    const o = decide(directive, age, changed);
    clock.innerHTML = `${age} <small>s</small>`;
    track.style.setProperty("--fresh", String(freshUntil(directive)));
    headerEl.textContent = `Cache-Control: ${HEADER[directive]}`;

    if (o.kind === "cache") {
      reqEl.innerHTML = `<span class="hc-muted">${T.rules.noneCache}</span>`;
      resEl.textContent = T.rules.fromCache;
      bytesEl.textContent = "0 B";
    } else if (o.kind === "revalidate") {
      reqEl.textContent = `GET /app.css, If-None-Match: ${etag}`;
      resEl.textContent = o.status === 304 ? "304 Not Modified" : "200 OK";
      bytesEl.textContent = o.status === 304 ? T.rules.zeroBody : SIZE;
    } else {
      reqEl.textContent = "GET /app.css";
      resEl.textContent = "200 OK";
      bytesEl.textContent = SIZE;
    }
    const version = changed ? (o.current ? "new" : "old") : "same";
    fileEl.className = `val ${o.current ? "" : "bad"}`;
    fileEl.textContent = version === "new" ? T.rules.newCss : version === "old" ? T.rules.oldCss : T.rules.unchanged;

    let text: string;
    let ok = true;
    if (!o.current) {
      ok = false;
      text = `${svg("warning")}${T.rules.oldFile}`;
    } else if (o.kind === "cache") {
      text = `${svg("zap")}${T.rules.noRequest}`;
    } else if (o.kind === "revalidate") {
      text = o.status === 304 ? `${svg("check")}${T.rules.keptCopy}` : `${svg("check")}${T.rules.gotNew}`;
    } else {
      text = `${svg("rotate-ccw")}${T.rules.downloadsAgain}`;
    }
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = text;

    const rulesTags = { "max-age": ["maxage", o.kind === "cache" ? "fresh" : "stale"], "no-cache": ["nocache"], "no-store": ["nostore"], immutable: ["immutable"] }[directive];
    const key = `${directive}|${o.kind}|${o.status}|${o.current}`;
    if (key !== last) {
      lightCode("rules", rulesTags);
      lightCode("revalidate", o.kind === "revalidate" ? ["reval", String(o.status)] : null);
      last = key;
    }
  }

  picker.addEventListener("valuechange", (e) => {
    directive = ((e as CustomEvent<{ value: string | null }>).detail.value ?? directive) as Directive;
    paint();
  });
  changedPicker.addEventListener("valuechange", (e) => {
    changed = (e as CustomEvent<{ value: string | null }>).detail.value === "changed";
    paint();
  });
  slider.addEventListener("valuechange", (e) => {
    age = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}

/* ---------- 03 Hashed file names ---------- */
{
  const input = byId("css-input") as HTMLInputElement;
  const bodyEl = byId("css-body");
  const hashEl = byId("bust-hash");
  const fileEl = byId("bust-file");
  const linkEl = byId("bust-link");
  const checksEl = byId("bust-checks");
  const oldHash = contentHash(CSS_V1);
  let wasChanged: boolean | null = null;

  function paint() {
    const extra = input.value.trim();
    const css = extra ? `${CSS_V1}\n${extra}` : CSS_V1;
    const hash = contentHash(css);
    const changed = hash !== oldHash;
    const name = `app.${hash}.css`;

    bodyEl.innerHTML = esc(CSS_V1) + (extra ? `\n<span class="hl">${esc(extra)}</span>` : "");
    hashEl.textContent = hash;
    fileEl.innerHTML = `app.<span class="${changed ? "hc-new" : ""}">${hash}</span>.css`;
    linkEl.textContent = `<link href="/assets/${name}">`;

    const row = (ok: boolean, name: string, text: string) =>
      `<div class="check-row ${ok ? "ok" : "bad"}">${svg(ok ? "check" : "x")}<span><b class="hc-name">${esc(name)}</b> ${text}</span></div>`;
    checksEl.innerHTML = changed
      ? row(false, "/app.css", T.busting.stillCached) + row(true, `/assets/${name}`, T.busting.newName)
      : row(true, "/app.css", T.busting.stillRight) + row(true, `/assets/${name}`, T.busting.stillRight);

    if (changed !== wasChanged) {
      lightCode("build", changed ? ["hash", "link"] : "hash");
      lightCode("serve", changed ? ["immutable", "html"] : "immutable");
      wasChanged = changed;
    }
  }

  input.addEventListener("input", () => {
    paint();
    flash(fileEl);
  });
  paint();
}
