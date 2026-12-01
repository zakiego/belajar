import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { CSS_V1, HEADER, SIZE, contentHash, decide, etagOf, type Directive } from "./cache";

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
        <div><span class="lab">/app.css</span><span class="val hc-muted">not stored</span></div>
      </div>`;
    }
    const fresh = age < MAX_AGE;
    return `<div class="compare ${cls}" style="margin-top:0">
      <div><span class="lab">etag</span><span class="val">${esc(etag)}</span></div>
      <div><span class="lab">age</span><span class="val">${age} s <span class="hc-muted">of max-age ${MAX_AGE}</span></span></div>
      <div><span class="lab">state</span><span class="val ${fresh ? "hc-fresh" : "hc-stale"}">${fresh ? "fresh" : "stale"}</span></div>
    </div>`;
  };
  const row = (ok: boolean, icon: IconName, text: string) =>
    `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;

  const steps: Step[] = [
    {
      caption: "The page needs app.css, and the cache is empty",
      button: "Request app.css",
      enter() {
        light(null);
        dimServer(false);
        flow.active("page");
        panel.innerHTML = `${label("Browser cache")}${entry(null)}`;
      },
    },
    {
      pending: "Checking the cache…",
      caption: "Nothing stored, so the request goes on to the server",
      button: "Send the file",
      async enter(ctx) {
        light("miss");
        dimServer(false);
        flow.active("page");
        panel.innerHTML = `${label("Request")}<pre class="hc-wire">GET /app.css HTTP/1.1\nHost: shop.test</pre>`;
        await flow.move(ctx, "page", "cache", "GET /app.css");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", row(false, "x", "Cache miss: /app.css isn't stored"));
        await flow.move(ctx, "cache", "server", "GET /app.css");
        flow.active("server");
      },
    },
    {
      pending: "Sending…",
      caption: "It comes back with max-age=60 and an ETag, and the cache keeps a copy",
      button: "Ask again 30 s later",
      async enter(ctx) {
        light("send");
        dimServer(false);
        flow.active("server");
        panel.innerHTML = `${label("Response")}<pre class="hc-wire">HTTP/1.1 200 OK\n<span class="hl">Cache-Control: max-age=60</span>\n<span class="hl">ETag: ${esc(etag)}</span>\nContent-Length: 48213</pre>`;
        await flow.move(ctx, "server", "cache", `200 · ${SIZE}`, "token");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label("Stored in the cache")}${entry(0)}</div>`);
        await flow.move(ctx, "cache", "page", "200 OK", "ok");
        flow.active("page");
      },
    },
    {
      pending: "Checking the cache…",
      caption: "30 s old is still fresh, so the cache answers on its own",
      button: "Ask again 90 s later",
      async enter(ctx) {
        light("fresh");
        dimServer(true);
        flow.active("page");
        panel.innerHTML = `${label("Browser cache", " <b>30 s later</b>")}${entry(30)}`;
        await flow.move(ctx, "page", "cache", "GET /app.css");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", row(true, "check", "Fresh: 30 s is under max-age 60"));
        await flow.move(ctx, "cache", "page", "200 from cache", "ok");
        flow.active("page");
        panel.insertAdjacentHTML("beforeend", row(true, "zap", "No request reached the server, 0 bytes downloaded"));
      },
    },
    {
      pending: "Checking the cache…",
      caption: "90 s old is stale, so the cache asks if the file changed",
      button: "Server checks the ETag",
      async enter(ctx) {
        light("stale");
        dimServer(false);
        flow.active("page");
        panel.innerHTML = `${label("Browser cache", " <b>90 s later</b>")}${entry(90)}`;
        await flow.move(ctx, "page", "cache", "GET /app.css");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", row(false, "clock", "Stale: 90 s is past max-age 60"));
        await flow.move(ctx, "cache", "server", `If-None-Match: ${etag}`, "token");
        flow.active("server");
      },
    },
    {
      pending: "Comparing…",
      caption: "Same ETag, so the server sends 304 and no body",
      button: "Start over",
      async enter(ctx) {
        light("304");
        dimServer(false);
        flow.active("server");
        panel.innerHTML = `${label("Server")}<div class="compare" style="margin-top:0">
            <div><span class="lab">asked for</span><span class="val">${esc(etag)}</span></div>
            <div><span class="lab">current</span><span class="val">${esc(etag)}</span></div>
          </div>${row(true, "check", "Match: the file didn't change")}`;
        await ctx.wait(600);
        await flow.move(ctx, "server", "cache", "304 · 0 B", "ok");
        flow.active("cache");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label("Browser cache", " <b>fresh again for 60 s</b>")}${entry(0)}</div>`);
        await flow.move(ctx, "cache", "page", "200 from cache", "ok");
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
      reqEl.innerHTML = `<span class="hc-muted">none, the cache answers</span>`;
      resEl.textContent = "200 from cache";
      bytesEl.textContent = "0 B";
    } else if (o.kind === "revalidate") {
      reqEl.textContent = `GET /app.css, If-None-Match: ${etag}`;
      resEl.textContent = o.status === 304 ? "304 Not Modified" : "200 OK";
      bytesEl.textContent = o.status === 304 ? "0 B body" : SIZE;
    } else {
      reqEl.textContent = "GET /app.css";
      resEl.textContent = "200 OK";
      bytesEl.textContent = SIZE;
    }
    const version = changed ? (o.current ? "new" : "old") : "same";
    fileEl.className = `val ${o.current ? "" : "bad"}`;
    fileEl.textContent = version === "new" ? "the new app.css" : version === "old" ? "the old app.css" : "app.css, unchanged";

    let text: string;
    let ok = true;
    if (!o.current) {
      ok = false;
      text = `${svg("warning")}Old file. The cache doesn't know the server changed it`;
    } else if (o.kind === "cache") {
      text = `${svg("zap")}Fresh, so no request at all`;
    } else if (o.kind === "revalidate") {
      text = o.status === 304 ? `${svg("check")}Checked with the server, kept the copy` : `${svg("check")}Checked with the server, got the new file`;
    } else {
      text = `${svg("rotate-ccw")}Nothing was kept, so it downloads again`;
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
      ? row(false, "/app.css", "is still cached, so they keep the old styles") + row(true, `/assets/${name}`, "is a new name, so it's a miss and they download it")
      : row(true, "/app.css", "is cached and still right") + row(true, `/assets/${name}`, "is cached and still right");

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
