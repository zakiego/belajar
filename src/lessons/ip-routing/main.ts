import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/slider";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { DST, LAB, SRC, WALK, bits, lookup, matches, parseIp, walk, type Route } from "./routes";
import { copy } from "./copy";

const T = pick(copy);
const H = T.hops;
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string, cls = "reveal") =>
  `<div class="check-row ${ok ? "ok" : "bad"} ${cls}">${svg(icon)}<span>${text}</span></div>`;

// One routing table as rows. `marks` decides each row's state: "" (not checked yet), hit, miss or win.
function tableHtml(routes: Route[], marks: string[] = []) {
  const cells = routes
    .map((r, i) => {
      const m = marks[i] ?? "";
      const hop = r.via ? `${r.via} <small>${esc(r.hop)}</small>` : `${H.direct} <small>${esc(r.hop)}</small>`;
      const tag = m === "win" ? T.lpm.winner : m === "hit" ? T.lpm.match : m === "miss" ? T.lpm.noMatch : "";
      return `<div class="ipr-row ${m}" data-i="${i}"><span class="p">${r.prefix}</span><span class="h">${hop}</span><span class="m">${tag}</span></div>`;
    })
    .join("");
  return `<div class="ipr-row ipr-head"><span>${T.page.prefix}</span><span>${T.page.nextHop}</span><span></span></div>${cells}`;
}

const marksFor = (routes: Route[], dst: number) => {
  const best = lookup(dst, routes);
  return routes.map((r) => (r === best ? "win" : matches(dst, r) ? "hit" : "miss"));
};

/* ---------- 01 One packet, four hops ---------- */
{
  const root = byId("flow-hops");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const dst = parseIp(DST)!;
  const light = (host: string | null, forward: string | string[] | null) => {
    lightCode("host", host);
    lightCode("forward", forward);
  };
  const header = (ttl: number, changed = false) => `${label(H.header)}<div class="compare" style="margin-top:0">
      <div><span class="lab">src</span><span class="val">${SRC}</span></div>
      <div><span class="lab">dst</span><span class="val">${DST}</span></div>
      <div><span class="lab">${H.ttl}</span><span class="val ${changed ? "ipr-ttl-hl" : ""}" data-ttl>${ttl}</span></div>
    </div>`;
  const tableBlock = (who: string, routes: Route[]) =>
    `<div style="margin-top:20px">${label(H.tableOf(who))}<div class="ipr-table" data-table>${tableHtml(routes)}</div></div>`;

  // Check the rows one by one, then name the winner.
  async function evaluate(ctx: Ctx, routes: Route[]) {
    const el = panel.querySelector<HTMLElement>("[data-table]")!;
    const marks = marksFor(routes, dst);
    const shown: string[] = [];
    for (let i = 0; i < routes.length; i++) {
      await ctx.wait(380);
      shown[i] = marks[i] === "miss" ? "miss" : "hit";
      el.innerHTML = tableHtml(routes, shown);
    }
    await ctx.wait(380);
    el.innerHTML = tableHtml(routes, marks);
    const best = lookup(dst, routes)!;
    panel.insertAdjacentHTML("beforeend", row(true, "check", best.via ? H.winner(best.prefix, best.hop) : H.onLink));
  }

  // Packet arrives at a router: TTL goes down by 1, then the table is read.
  async function hop(ctx: Ctx, from: string, to: string, ttlIn: number, who: string, routes: Route[]) {
    panel.innerHTML = header(ttlIn) + tableBlock(who, routes);
    await flow.move(ctx, from, to, `TTL ${ttlIn}`);
    flow.active(to);
    panel.querySelector("[data-ttl]")!.outerHTML = `<span class="val ipr-ttl-hl" data-ttl>${ttlIn - 1}</span>`;
    flash(panel.querySelector("[data-ttl]"));
    await evaluate(ctx, routes);
  }

  const steps: Step[] = [
    {
      caption: H.wants,
      button: H.toR1,
      enter() {
        light("host", null);
        flow.active("laptop");
        panel.innerHTML = header(64) + tableBlock(T.page.laptop, WALK.laptop);
        panel.querySelector("[data-table]")!.innerHTML = tableHtml(WALK.laptop, marksFor(WALK.laptop, dst));
        panel.insertAdjacentHTML("beforeend", row(true, "check", H.winner("0.0.0.0/0", "R1"), ""));
      },
    },
    {
      pending: H.sending,
      caption: H.atR1,
      button: H.toR2,
      async enter(ctx) {
        light(null, ["ttl", "lookup", "via"]);
        flow.active("laptop");
        await hop(ctx, "laptop", "r1", 64, "R1", WALK.r1);
      },
    },
    {
      pending: H.sending,
      caption: H.atR2,
      button: H.toR3,
      async enter(ctx) {
        light(null, ["ttl", "lookup", "via"]);
        flow.active("r1");
        await hop(ctx, "r1", "r2", 63, "R2", WALK.r2);
      },
    },
    {
      pending: H.sending,
      caption: H.atR3,
      button: H.deliver,
      async enter(ctx) {
        light(null, ["ttl", "lookup", "direct"]);
        flow.active("r2");
        await hop(ctx, "r2", "r3", 62, "R3", WALK.r3);
      },
    },
    {
      pending: H.delivering,
      caption: H.arrived,
      button: H.startOver,
      async enter(ctx) {
        light(null, "direct");
        flow.active("r3");
        panel.innerHTML = header(61);
        await flow.move(ctx, "r3", "server", "TTL 61", "ok");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", row(true, "check", H.sameIps) + row(true, "check", H.threeRouters));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Longest prefix match ---------- */
{
  const input = byId("lpm-input") as HTMLInputElement;
  const tableEl = byId("lpm-table");
  const bitsEl = byId("lpm-bits");
  const status = byId("lpm-status");
  let last = "";

  // 32 bits in octets. Inside the prefix a bit is "eq" or "ne" against dst, past it the route doesn't care.
  function bitLine(name: string, value: number, len: number, dst: number | null) {
    const b = bits(value);
    const d = dst === null ? null : bits(dst);
    let html = "";
    for (let i = 0; i < 32; i++) {
      if (i && i % 8 === 0) html += `<span class="dot">.</span>`;
      const cls = i >= len ? "off" : d === null ? "on" : b[i] === d[i] ? "eq" : "ne";
      html += `<span class="${cls}">${b[i]}</span>`;
    }
    return `<div class="ipr-bitrow"><span class="n">${name}</span><span class="b">${html}</span></div>`;
  }

  function paint() {
    const text = input.value.trim();
    const dst = parseIp(text);
    const best = dst === null ? null : lookup(dst, LAB);
    tableEl.innerHTML = tableHtml(LAB, dst === null ? [] : marksFor(LAB, dst));
    bitsEl.innerHTML =
      (dst === null ? "" : bitLine("dst", dst, 32, null)) +
      LAB.map((r) => bitLine(`/${r.len}`, r.net, r.len, dst)).join("");

    // Still typing: digits and dots, not all four parts yet.
    const partial = /^[\d.]*$/.test(text) && text.split(".").length < 4;
    if (!text || (dst === null && partial)) {
      status.className = "status";
      status.textContent = T.lpm.type;
    } else if (dst === null || !best) {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${T.lpm.invalid}`;
    } else {
      const n = LAB.filter((r) => matches(dst, r)).length;
      status.className = "status ok";
      const msg = best.len === 0 ? T.lpm.onlyDefault : best.via ? T.lpm.wins(best.prefix, n) : T.lpm.direct(best.prefix);
      status.innerHTML = `${svg("check")}${msg}`;
    }

    const key = best ? best.prefix : "";
    if (key !== last) {
      lightCode("table", best ? `r${best.len}` : null);
      lightCode("lookup", best ? ["scan", "mask", "longest"] : null);
      if (best) flash(tableEl.querySelector(".ipr-row.win"));
      last = key;
    }
  }

  input.addEventListener("input", paint);
  paint();
}

/* ---------- 03 TTL ---------- */
{
  const slider = byId("ttl-slider");
  const sw = byId("ttl-loop");
  const now = byId("ttl-now");
  const hopsEl = byId("ttl-hops");
  const status = byId("ttl-status");
  let ttl = 4;
  let loop = false;
  let last = "";

  function paint() {
    now.textContent = String(ttl);
    const r = walk(ttl, loop);
    hopsEl.innerHTML =
      r.hops
        .map((h) => (h.dropped ? row(false, "x", T.ttl.dropped(h.router), "") : row(true, "arrow", T.ttl.hop(h.router, h.ttl, h.ttl - 1), "")))
        .join("") + (r.delivered ? "" : row(false, "warning", T.ttl.icmp(r.hops.at(-1)!.router), ""));

    if (r.delivered) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.ttl.delivered(r.left)}`;
    } else {
      const at = r.hops.at(-1)!.router;
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${r.hops.length > 3 ? T.ttl.looped(r.hops.length) : T.ttl.diedAt(at, r.hops.length)}`;
    }
    const key = `${ttl}|${loop}`;
    if (key !== last) {
      lightCode("ttl", r.delivered ? "ttl" : ["ttl", "expire"]);
      flash(status);
      last = key;
    }
  }

  slider.addEventListener("valuechange", (e) => {
    ttl = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  sw.addEventListener("checkedchange", (e) => {
    loop = !!(e as CustomEvent<{ value: boolean }>).detail.value;
    paint();
  });
  paint();
}
