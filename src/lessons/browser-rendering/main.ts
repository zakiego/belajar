import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import {
  CSS,
  HTML,
  RUNS,
  STAGES,
  VALUES,
  VIEWPORT,
  forcedLayouts,
  kindOf,
  layoutBoxes,
  nextWidth,
  parseCss,
  perSecond,
  type Order,
  type Prop,
} from "./pipeline";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

/* ---------- 01 From text to pixels ---------- */
{
  const root = byId("flow-render");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const light = (tag: string | null) => {
    lightCode("pipeline", tag);
    lightCode("css", tag);
  };

  // The browser's own parser builds the DOM, so the tree below is the real one.
  const doc = new DOMParser().parseFromString(HTML, "text/html");
  const rules = parseCss(CSS);

  type Row = { depth: number; name: string; text: boolean; hidden: boolean; sel: string[] };
  function walk(node: Node, depth: number, parentHidden: boolean, out: Row[]) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent!.replace(/\s+/g, " ");
      if (text.trim()) out.push({ depth, name: `"${text}"`, text: true, hidden: parentHidden, sel: [] });
      return;
    }
    if (!(node instanceof Element)) return;
    const sel = rules.filter((r) => node.matches(r.selector)).map((r) => r.selector);
    const none = rules.some((r) => node.matches(r.selector) && r.decls.some(([k, v]) => k === "display" && v === "none"));
    // head is display: none in every browser's default stylesheet
    const hidden = parentHidden || none || node.localName === "head";
    const name = node.localName + (node.classList.length ? `.${[...node.classList].join(".")}` : "");
    out.push({ depth, name, text: false, hidden, sel });
    node.childNodes.forEach((c) => walk(c, depth + 1, hidden, out));
  }
  const allRows: Row[] = [];
  walk(doc.documentElement, 0, false, allRows);

  const tree = (styled: boolean) =>
    `<ul class="br-tree">${allRows
      .map((r, k) => {
        const off = styled && r.hidden;
        const tag = styled && !r.text && r.sel.length && !off ? `<span class="br-sel">${esc(r.sel.join(", "))}</span>` : "";
        const gone = off && !allRows[k - 1]?.hidden ? `<span class="br-gone">${F.notRendered}</span>` : "";
        return `<li class="${r.text ? "txt" : ""}${off ? " off" : ""}" style="--depth:${r.depth}"><span>${esc(r.name)}</span>${tag}${gone}</li>`;
      })
      .join("")}</ul>`;

  const source = `<div class="br-files">
      <div>${label("index.html")}<pre class="br-wire">${esc(HTML)}</pre></div>
      <div>${label("app.css")}<pre class="br-wire">${esc(CSS)}</pre></div>
    </div>`;

  const boxes = layoutBoxes();
  const H = boxes[0].h;
  const layoutView = () => {
    const rects = boxes
      .map(
        (b, k) =>
          `<g class="br-rect${k ? "" : " outer"}" style="--d:${k * 220}ms"><rect x="${b.x + 0.5}" y="${b.y + 0.5}" width="${b.w - 1}" height="${b.h - 1}" rx="2"/>${k ? `<text x="${b.x + 8}" y="${b.y + b.h / 2 + 4}">${esc(b.name)}</text>` : ""}</g>`,
      )
      .join("");
    const rows = boxes
      .map((b) => `<div><span class="lab">${esc(b.name)}</span><span class="val">x ${b.x}, y ${b.y}, ${b.w} × ${b.h}</span></div>`)
      .join("");
    return `${label(F.viewport(VIEWPORT))}<svg class="br-layout" viewBox="0 0 ${VIEWPORT} ${H}" aria-hidden="true">${rects}</svg><div class="compare br-boxes">${rows}</div>`;
  };

  // Real text widths from the font, the way paint needs them.
  const measure = (text: string, font: string) => {
    const g = document.createElement("canvas").getContext("2d");
    if (!g) return 0;
    g.font = font;
    return Math.round(g.measureText(text).width);
  };
  const paintView = () => {
    const p = boxes[2];
    const endsW = measure("Ends ", "16px sans-serif");
    const lines = [
      `drawText("Sale", x 0, y 0, 32px sans-serif)`,
      `drawText("Ends ", x 0, y ${p.y}, 16px, gray)`,
      `drawText("today", x ${endsW}, y ${p.y}, bold 16px, gray)`,
    ];
    return `${label(F.paintList)}<pre class="br-wire">${lines.map((l, k) => `<span class="reveal" style="--d:${k * 260}ms">${esc(l)}</span>`).join("\n")}</pre>`;
  };
  const frameView = () =>
    `${label(F.frame)}<div class="br-screen reveal"><div class="br-screen-h1">Sale</div><div class="br-screen-p">Ends <b>today</b></div></div>
    <div class="check-row ok reveal" style="--d:300ms">${svg("layers")}${F.oneLayer}</div>`;

  const steps: Step[] = [
    {
      caption: F.gotText,
      button: F.parseHtml,
      enter() {
        light(null);
        flow.active("files");
        panel.innerHTML = `${label(F.source)}${source}`;
      },
    },
    {
      pending: F.parsing,
      caption: F.domBuilt,
      button: F.parseCss,
      async enter(ctx) {
        light("dom");
        flow.active("files");
        panel.innerHTML = "";
        await flow.move(ctx, "files", "trees", "index.html");
        flow.active("trees");
        panel.innerHTML = `<div class="reveal">${label(F.domTree)}${tree(false)}</div>`;
      },
    },
    {
      pending: F.parsing,
      caption: F.cssomBuilt,
      button: F.buildTree,
      async enter(ctx) {
        light("cssom");
        flow.active("files");
        panel.innerHTML = "";
        await flow.move(ctx, "files", "trees", "app.css");
        flow.active("trees");
        const list = rules
          .map((r, k) => `<div class="reveal" style="--d:${k * 120}ms"><span class="lab">${esc(r.selector)}</span><span class="val">${esc(r.decls.map(([p, v]) => `${p}: ${v}`).join("; "))}</span></div>`)
          .join("");
        panel.innerHTML = `${label(F.cssom, ` <b>${F.rules(rules.length)}</b>`)}<div class="compare br-rules" style="margin-top:0">${list}</div>`;
      },
    },
    {
      pending: F.matching,
      caption: F.treeBuilt,
      button: F.runLayout,
      async enter(ctx) {
        light("tree");
        flow.active("trees");
        panel.innerHTML = `${label(F.domTree)}${tree(false)}`;
        await ctx.wait(700);
        panel.innerHTML = `<div class="reveal">${label(F.renderTree)}${tree(true)}</div>`;
      },
    },
    {
      pending: F.layingOut,
      caption: F.laidOut,
      button: F.paint,
      async enter(ctx) {
        light("layout");
        flow.active("trees");
        panel.innerHTML = "";
        await flow.move(ctx, "trees", "layout", F.renderTree);
        flow.active("layout");
        panel.innerHTML = layoutView();
      },
    },
    {
      pending: F.painting,
      caption: F.painted,
      button: F.composite,
      async enter(ctx) {
        light("paint");
        flow.active("layout");
        panel.innerHTML = "";
        await flow.move(ctx, "layout", "screen", F.boxes(boxes.length));
        flow.active("screen");
        panel.innerHTML = paintView();
      },
    },
    {
      pending: F.compositing,
      caption: F.composited,
      button: F.startOver,
      async enter(ctx) {
        light("composite");
        flow.active("screen");
        panel.innerHTML = paintView();
        await ctx.wait(500);
        panel.innerHTML = frameView();
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Change one property ---------- */
{
  const C = T.change;
  const picker = byId("br-prop");
  const box = byId("br-box");
  const stagesEl = byId("br-stages");
  const status = byId("br-status");
  let prop: Prop = "width";
  let flipped = false;

  function reset() {
    (Object.keys(VALUES) as Prop[]).forEach((p) => box.style.setProperty(p, VALUES[p][0]));
    flipped = false;
    stagesEl.querySelectorAll<HTMLElement>("[data-stage]").forEach((el) => {
      el.classList.remove("on", "off");
      el.querySelector("[data-state]")!.textContent = "";
    });
    status.className = "status";
    status.textContent = C.pick;
    lightCode("props", null);
    lightCode("box", null);
  }

  function change() {
    flipped = !flipped;
    box.style.setProperty(prop, VALUES[prop][flipped ? 1 : 0]);
    STAGES.forEach((s, k) => {
      const el = stagesEl.querySelector<HTMLElement>(`[data-stage="${s}"]`)!;
      const on = RUNS[prop].includes(s);
      el.classList.toggle("on", on);
      el.classList.toggle("off", !on);
      el.querySelector("[data-state]")!.innerHTML = `<span class="reveal" style="--d:${k * 140}ms">${on ? C.times(perSecond(prop, s)) : C.skipped}</span>`;
    });
    const kind = kindOf(prop);
    status.className = `status ${kind === "reflow" ? "bad" : "ok"}`;
    status.innerHTML = `${svg(kind === "reflow" ? "warning" : kind === "repaint" ? "sparkles" : "zap")}${C[kind]}`;
    lightCode("props", prop);
    lightCode("box", prop);
  }

  picker.addEventListener("valuechange", (e) => {
    prop = ((e as CustomEvent<{ value: string | null }>).detail.value ?? prop) as Prop;
    reset();
  });
  byId("br-change").addEventListener("action", change);
  reset();
}

/* ---------- 03 Layout thrashing ---------- */
{
  const X = T.thrash;
  const orderPicker = byId("th-order");
  const slider = byId("th-slider");
  const countEl = byId("th-n");
  const host = byId("th-bars");
  const figures = byId("th-figures");
  const status = byId("th-status");
  let order: Order = "interleaved";
  let bars: HTMLElement[] = [];

  function build(n: number) {
    host.innerHTML = Array.from({ length: n }, (_, k) => `<i style="width:${k % 2 ? 14 : 8}px"></i>`).join("");
    bars = [...host.children] as HTMLElement[];
    countEl.textContent = formatNumber(n);
  }

  const fig = (lab: string, val: string, cls = "") => `<div><span class="lab">${lab}</span><span class="val ${cls}">${val}</span></div>`;
  function idle() {
    figures.innerHTML = fig(X.forced, `<span class="br-muted">${X.notRun}</span>`) + fig(X.frameEnd, `<span class="br-muted">${X.notRun}</span>`) + fig(X.time, `<span class="br-muted">${X.notRun}</span>`);
    status.className = "status";
    status.textContent = X.pick;
    lightCode("thrash", order === "interleaved" ? "interleaved" : null);
    lightCode("batch", order === "batched" ? "batched" : null);
  }

  function run() {
    // The real loop, on real elements. Timing is whatever this device takes.
    const t0 = performance.now();
    if (order === "interleaved") {
      for (const bar of bars) {
        const w = bar.offsetWidth;
        bar.style.width = `${nextWidth(w)}px`;
      }
    } else {
      const widths = bars.map((b) => b.offsetWidth);
      bars.forEach((b, i) => {
        b.style.width = `${nextWidth(widths[i])}px`;
      });
    }
    const ms = performance.now() - t0;
    const forced = forcedLayouts(bars.length, order);
    figures.innerHTML =
      fig(X.forced, formatNumber(forced), forced ? "bad" : "") + fig(X.frameEnd, "1") + fig(X.time, X.ms(ms < 10 ? ms.toFixed(2) : ms.toFixed(1)));
    figures.querySelectorAll(".val").forEach((v) => flash(v));
    status.className = `status ${forced ? "bad" : "ok"}`;
    status.innerHTML = forced ? `${svg("warning")}${X.slow(forced)}` : `${svg("check")}${X.fast}`;
  }

  orderPicker.addEventListener("valuechange", (e) => {
    order = ((e as CustomEvent<{ value: string | null }>).detail.value ?? order) as Order;
    idle();
  });
  slider.addEventListener("valuechange", (e) => {
    build(Number((e as CustomEvent<{ value: number }>).detail.value));
    idle();
  });
  byId("th-run").addEventListener("action", run);
  build(400);
  idle();
}
