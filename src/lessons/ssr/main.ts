import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import { isNewPrice, load, renderedAt, type Fresh, type Mode } from "./timing";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const F = T.flow;

// The HTML each approach sends, with the visible product filled in from copy.
const SHELL_HTML = `<!doctype html>
<div id="root"></div>
<script src="/app.js"></script>`;
const fullHtml = (hl = false) => {
  const line = (s: string) => (hl ? `<span class="hl">${esc(s)}</span>` : esc(s));
  return `${esc("<!doctype html>\n<div id=\"root\">")}
  ${line(`<h1>${F.productName}</h1>`)}
  ${line(`<p>${F.priceTag}</p>`)}
  ${line(`<button>${F.buy}</button>`)}
${esc("</div>\n<script src=\"/app.js\"></script>")}`;
};

/* ---------- 01 Who builds the HTML ---------- */
{
  const root = byId("flow-ssr");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (tag: string | string[] | null) => {
    lightCode("client", tag);
    lightCode("server", tag);
  };
  const dimDb = (on: boolean) => flow.node("db").toggleAttribute("data-dim", on);

  type View = "blank" | "loading" | "content";
  const preview = (v: View, fresh = false) => {
    const body =
      v === "blank"
        ? `<span class="sr-empty">${F.blank}</span>`
        : v === "loading"
          ? `<span class="sr-empty">${F.loading}</span>`
          : `<div class="${fresh ? "reveal" : ""}"><div class="sr-p-name">${esc(F.productName)}</div><div class="sr-p-price">${esc(F.priceTag)}</div><span class="sr-p-btn">${esc(F.buy)}</span></div>`;
    return `<div class="sr-preview-wrap">${label(F.preview)}<div class="sr-preview">${body}</div></div>`;
  };
  const wire = (html: string, cls = "") => `<pre class="sr-wire ${cls}">${html}</pre>`;
  const row = (ok: boolean, icon: IconName, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;
  const json = `{ "id": 42, "name": "${F.productName}", "price": "${F.priceTag}" }`;

  const steps: Step[] = [
    {
      caption: F.csrStart,
      button: F.request,
      enter() {
        light(null);
        dimDb(false);
        flow.active("browser");
        panel.innerHTML = `${label("GET", ` <b>${F.product}</b>`)}${preview("blank")}`;
      },
    },
    {
      pending: F.requesting,
      caption: F.shell,
      button: F.loadJs,
      async enter(ctx) {
        light("shell");
        dimDb(false);
        flow.active("browser");
        panel.innerHTML = "";
        await flow.move(ctx, "browser", "server", `GET ${F.product}`);
        flow.active("server");
        await flow.move(ctx, "server", "browser", "200 · 1 KB", "ok");
        flow.active("browser");
        panel.innerHTML = `<div class="reveal">${label("index.html")}${wire(esc(SHELL_HTML))}</div>${preview("blank")}`;
      },
    },
    {
      pending: F.loadingJs,
      caption: F.jsRuns,
      button: F.fetchData,
      async enter(ctx) {
        light("js");
        dimDb(false);
        flow.active("browser");
        panel.innerHTML = preview("blank");
        await flow.move(ctx, "browser", "server", "GET /app.js");
        flow.active("server");
        await flow.move(ctx, "server", "browser", "app.js · 180 KB", "token");
        flow.active("browser");
        panel.innerHTML = preview("loading");
      },
    },
    {
      pending: F.fetching,
      caption: F.csrDone,
      button: F.trySsr,
      async enter(ctx) {
        light(["fetch", "done"]);
        dimDb(false);
        flow.active("browser");
        panel.innerHTML = preview("loading");
        await flow.move(ctx, "browser", "db", "GET /api/product/42");
        flow.active("db");
        await flow.move(ctx, "db", "browser", "200 · JSON", "ok");
        flow.active("browser");
        panel.innerHTML = `${label("JSON")}${wire(esc(json))}${preview("content", true)}${row(false, "clock", F.trips(3))}`;
      },
    },
    {
      pending: F.rendering,
      caption: F.ssrRender,
      button: F.sendHtml,
      async enter(ctx) {
        light("ssr");
        dimDb(false);
        flow.active("browser");
        panel.innerHTML = "";
        await flow.move(ctx, "browser", "server", `GET ${F.product}`);
        flow.active("server");
        await flow.move(ctx, "server", "db", "db.product(42)");
        flow.active("db");
        await flow.move(ctx, "db", "server", "row", "ok");
        flow.active("server");
        panel.innerHTML = `<div class="reveal">${label(T.page.server, " <b>render(product)</b>")}${wire(fullHtml(true))}</div>`;
      },
    },
    {
      pending: F.sending,
      caption: F.ssrDone,
      button: F.trySsg,
      async enter(ctx) {
        light("send");
        dimDb(false);
        flow.active("server");
        panel.innerHTML = `${label(T.page.server, " <b>render(product)</b>")}${wire(fullHtml(true))}`;
        await flow.move(ctx, "server", "browser", "200 · 14 KB", "ok");
        flow.active("browser");
        panel.innerHTML = `${preview("content", true)}${row(true, "zap", F.oneTrip)}`;
      },
    },
    {
      pending: F.building,
      caption: F.ssgDone,
      button: F.startOver,
      async enter(ctx) {
        light("ssg");
        dimDb(false);
        flow.active(["server", "db"]);
        panel.innerHTML = `${label(F.atBuild)}${wire(esc("dist/product/42.html  14 KB"))}`;
        await ctx.wait(900);
        dimDb(true);
        flow.active("browser");
        await flow.move(ctx, "browser", "server", "GET /product/42");
        flow.active("server");
        await flow.move(ctx, "server", "browser", "200 · 14 KB", "ok");
        flow.active("browser");
        panel.insertAdjacentHTML("beforeend", `${preview("content", true)}${row(true, "zap", F.oneTrip)}`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Race the three ---------- */
{
  const L = T.load;
  const chart = byId("ld-chart");
  const rttNow = byId("ld-rtt-now");
  const dataNow = byId("ld-data-now");
  const ttfbEl = byId("ld-ttfb");
  const contentEl = byId("ld-content");
  const interEl = byId("ld-interactive");
  const noteEl = byId("ld-note");
  const htmlEl = byId("ld-html");
  const status = byId("ld-status");
  const st = { mode: "csr" as Mode, rtt: 100, data: 200 };
  const pct = (ms: number, scale: number) => `${((ms / scale) * 100).toFixed(2)}%`;

  function paint(animate: boolean) {
    const r = load(st.mode, st.rtt, st.data);
    // One scale for all three, so switching modes shows the real difference.
    const scale = Math.max(...(["csr", "ssr", "ssg"] as Mode[]).map((m) => load(m, st.rtt, st.data).total));
    rttNow.textContent = L.ms(st.rtt);
    dataNow.textContent = L.ms(st.data);

    const rows = r.bars
      .map((b, k) => {
        const name = b.id === "exec" && st.mode !== "csr" ? L.hydrate : L.bars[b.id];
        const srv = b.server
          ? `<b class="sr-srv" style="left:${pct(b.server[0] - b.start, b.end - b.start)};width:${pct(b.server[1] - b.server[0], b.end - b.start)}"></b>`
          : "";
        return `<div class="sr-row${animate ? " reveal" : ""}" style="--d:${k * 90}ms"><span class="sr-row-lab">${name}</span><div class="sr-track"><i class="sr-bar ${b.kind}" style="left:${pct(b.start, scale)};width:${pct(b.end - b.start, scale)}">${srv}</i></div></div>`;
      })
      .join("");
    const mark = (ms: number, cls: string, text: string) =>
      `<span class="sr-mark ${cls}" style="left:${pct(ms, scale)}"><span>${text}</span></span>`;
    const marks = r.content === r.interactive ? mark(r.content, "both", T.page.content) : mark(r.content, "content", T.page.content) + mark(r.interactive, "inter", T.page.interactive);
    chart.innerHTML = `<div class="sr-rows">${rows}</div><div class="sr-overlay">${marks}</div>`;

    ttfbEl.textContent = L.ms(r.ttfb);
    contentEl.textContent = L.ms(r.content);
    interEl.textContent = L.ms(r.interactive);
    const csr = st.mode === "csr";
    noteEl.textContent = csr ? L.shellNote : L.fullNote;
    htmlEl.innerHTML = csr ? esc(SHELL_HTML) : fullHtml(true);
    status.className = `status ${csr ? "bad" : "sr-warn"}`;
    status.innerHTML = csr ? `${svg("clock")}${L.csr(L.ms(r.content))}` : `${svg("timer")}${L.gap(L.ms(r.interactive - r.content))}`;
    lightCode("modes", st.mode);
  }

  byId("ld-mode").addEventListener("valuechange", (e) => {
    st.mode = ((e as CustomEvent<{ value: string | null }>).detail.value ?? st.mode) as Mode;
    paint(true);
  });
  byId("ld-rtt").addEventListener("valuechange", (e) => {
    st.rtt = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint(false);
  });
  byId("ld-data").addEventListener("valuechange", (e) => {
    st.data = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint(false);
  });
  paint(false);
}

/* ---------- 03 Fresh or stale ---------- */
{
  const R = T.fresh;
  const nowEl = byId("fr-now");
  const showsEl = byId("fr-shows");
  const realEl = byId("fr-real");
  const atEl = byId("fr-at");
  const status = byId("fr-status");
  const st = { mode: "ssg" as Fresh, minute: 0 };
  let last = "";

  function paint() {
    const at = renderedAt(st.mode, st.minute);
    const shown = isNewPrice(at) ? R.newPrice : R.oldPrice;
    const real = isNewPrice(st.minute) ? R.newPrice : R.oldPrice;
    const ok = shown === real;
    nowEl.textContent = `${st.minute} ${T.page.minutes}`;
    showsEl.textContent = shown;
    showsEl.className = `val ${ok ? "" : "bad"}`;
    realEl.textContent = real;
    atEl.textContent = R.at(at);

    let text: string;
    if (st.mode === "ssr") text = R.ssr;
    else if (st.mode === "ssg") text = ok ? R.ssgOk : R.ssgOld;
    else text = ok ? R.isrOk(st.minute - at) : R.isrOld(st.minute - at);
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(ok ? "check" : "clock")}${text}`;

    const key = `${shown}|${at}`;
    if (key !== last) {
      flash(showsEl);
      last = key;
    }
    lightCode("fresh", st.mode);
  }

  byId("fr-mode").addEventListener("valuechange", (e) => {
    st.mode = ((e as CustomEvent<{ value: string | null }>).detail.value ?? st.mode) as Fresh;
    paint();
  });
  byId("fr-slider").addEventListener("valuechange", (e) => {
    st.minute = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}
