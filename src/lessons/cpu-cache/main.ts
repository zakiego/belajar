import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { flash, label } from "../../kit/util";
import {
  CORNER_COLS,
  CORNER_ROWS,
  LAT,
  LEVELS,
  SET_WAYS,
  avgNs,
  bits,
  chase,
  fmtBytes,
  hex,
  lruWay,
  splitAddress,
  walk,
  type Tally,
  type Walk,
} from "./sim";
import { copy } from "./copy";

const T = pick(copy);
const L = T.lookup;

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
// One decimal, in the page's number format.
const num1 = (n: number) => formatNumber(Math.round(n * 10) / 10);

/* ---------- 01 Look up one int ---------- */
{
  const root = byId("flow-lookup");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const ADDR = 0x00601c48;
  const NEXT = ADDR + 4;
  const { set, tag } = splitAddress(ADDR);
  const tagHex = hex(tag);
  const victim = lruWay(SET_WAYS);
  const light = (tag: string | string[] | null) => {
    lightCode("app", tag);
    lightCode("lookup", tag);
  };

  // The address as tag | set | offset, in bits and in numbers. `lit` marks the part that changed.
  const splitHtml = (addr: number, lit?: "offset") => {
    const s = splitAddress(addr);
    const b = bits(addr >>> 0, 32);
    const part = (cls: string, name: string, width: number, raw: string, value: string, d: number) =>
      `<div class="cu-part ${cls} reveal${lit === cls ? " lit" : ""}" style="--d:${d}ms"><span class="k">${name} · ${width}</span><span class="b">${raw}</span><span class="v">${value}</span></div>`;
    return `<p class="cu-addr">${hex(addr, 8)}</p><div class="cu-split">
      ${part("tag", L.tag, 20, b.slice(0, 20), hex(s.tag), 0)}
      ${part("set", L.set, 6, b.slice(20, 26), String(s.set), 250)}
      ${part("offset", L.offset, 6, b.slice(26), String(s.offset), 500)}
    </div>`;
  };

  type Way = { tag: number; age: number };
  // The 8 ways of the set. `mark` decides each row's icon and color.
  const waysHtml = (ways: Way[], mark: (w: Way, i: number) => "miss" | "hit" | "out" | "new" | "", stagger = 0) =>
    `<div class="cu-ways">${ways
      .map((w, i) => {
        const m = mark(w, i);
        const icon = m === "hit" || m === "new" ? svg("check") : m === "miss" || m === "out" ? svg("x") : "";
        return `<div class="cu-way ${m}${stagger ? " reveal" : ""}" style="--d:${i * stagger}ms"><span class="w">${i}</span><span class="t">${hex(w.tag)}</span><span class="a">${w.tag === tag && w.age === 0 ? "a[0]…a[15]" : L.usedAgo(w.age)}</span>${icon}</div>`;
      })
      .join("")}</div>`;

  const lookRow = (lvl: string, ok: boolean, ns: number, d = 0) =>
    `<div class="cu-look ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms"><span class="lab">${lvl}</span><span class="res">${svg(ok ? "check" : "x")}${ok ? L.found : L.miss}</span><span class="ns">${ns} ns</span></div>`;

  const filled = SET_WAYS.map((w, i) => (i === victim ? { tag, age: 0 } : { ...w, age: w.age + 1 }));

  const steps: Step[] = [
    {
      caption: L.wants,
      button: L.split,
      enter() {
        light("load");
        flow.active("cpu");
        panel.innerHTML = `${label(L.load)}<p class="cu-term">int x = a[0];</p>${label(L.address)}<p class="cu-addr">${hex(ADDR, 8)}</p>`;
      },
    },
    {
      pending: L.splitting,
      caption: L.fields,
      button: L.lookL1,
      async enter(ctx) {
        light("split");
        flow.active("cpu");
        panel.innerHTML = `${label(L.address)}${splitHtml(ADDR)}`;
        await ctx.wait(1300);
      },
    },
    {
      pending: L.checking,
      caption: L.l1Miss(set, tagHex),
      button: L.askOut,
      async enter(ctx) {
        light("look");
        flow.active("cpu");
        panel.innerHTML = label(L.l1Set(set), ` <b>${L.tag} ${tagHex}?</b>`);
        await flow.move(ctx, "cpu", "l1", `${L.tag} ${tagHex}`);
        flow.active("l1");
        panel.insertAdjacentHTML("beforeend", waysHtml(SET_WAYS, () => "miss", 180));
        await ctx.wait(8 * 180 + 400);
      },
    },
    {
      pending: L.asking,
      caption: L.allMiss,
      button: L.fetch,
      async enter(ctx) {
        light("miss");
        flow.active("l1");
        panel.innerHTML = `${label(L.lookups)}<div class="cu-looks">${lookRow("L1", false, LAT[0])}</div>`;
        const looks = panel.querySelector(".cu-looks")!;
        await flow.move(ctx, "l1", "ram", hex(ADDR & ~63, 8));
        looks.insertAdjacentHTML("beforeend", lookRow("L2", false, LAT[1]) + lookRow("L3", false, LAT[2], 300) + lookRow("RAM", true, LAT[3], 600));
        flow.active("ram");
        await ctx.wait(1000);
      },
    },
    {
      pending: L.fetching,
      caption: L.lineBack,
      button: L.readA1,
      async enter(ctx) {
        light("fill");
        flow.active("ram");
        const cells = Array.from({ length: 16 }, (_, i) => `<i class="${i === 0 ? "a0" : ""}"><span>${i}</span></i>`).join("");
        panel.innerHTML = `${label(L.oneLine)}<div class="cu-line">${cells}</div>`;
        await flow.move(ctx, "ram", "cpu", "64 B", "ok");
        flow.active(["cpu", "l1"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:18px">${label(L.l1Set(set))}${waysHtml(filled, (_, i) => (i === victim ? "new" : ""))}</div>
          <div class="check-row reveal" style="--d:300ms">${svg("rotate-ccw")}${L.evicts(hex(SET_WAYS[victim].tag), SET_WAYS[victim].age)}</div>
          <div class="check-row ok reveal" style="--d:600ms">${svg("clock")}${L.arrived(LAT[0] + LAT[1] + LAT[2] + LAT[3])}</div>`,
        );
        await ctx.wait(900);
      },
    },
    {
      pending: L.reading,
      caption: L.hit,
      button: L.startOver,
      async enter(ctx) {
        light("hit");
        flow.active("cpu");
        panel.innerHTML = `${label(L.address, ` <b>a[1]</b>`)}${splitHtml(NEXT, "offset")}`;
        await flow.move(ctx, "cpu", "l1", `${L.tag} ${tagHex}`);
        flow.active("l1");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${L.match(tagHex)}</div>`);
        await flow.move(ctx, "l1", "cpu", "1 ns", "ok");
        flow.active("cpu");
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Grow the data ---------- */
{
  const slider = byId("ws-slider");
  const nowEl = byId("ws-now");
  const avgEl = byId("ws-avg");
  const status = byId("ws-status");
  const rows = [...byId("ws-levels").querySelectorAll<HTMLElement>("[data-level]")];
  const memo = new Map<number, Tally>();
  let lastLevel = -1;

  function paint(step: number) {
    const bytes = 4096 << step;
    let t = memo.get(bytes);
    if (!t) {
      t = chase(bytes);
      memo.set(bytes, t);
    }
    const avg = avgNs(t);
    // The level that answered most reads.
    const top = t.counts.indexOf(Math.max(...t.counts));
    nowEl.textContent = fmtBytes(bytes);
    avgEl.textContent = `${num1(avg)} ns`;
    rows.forEach((row, k) => {
      const share = t.counts[k] / t.reads;
      row.style.setProperty("--s", String(share));
      row.toggleAttribute("data-top", k === top);
      row.querySelector("[data-pct]")!.textContent = `${Math.round(share * 100)}%`;
    });
    status.className = `status ${top === 3 ? "bad" : "ok"}`;
    status.innerHTML = top === 3 ? `${svg("warning")}${T.set.spills(num1(avg))}` : `${svg("check")}${T.set.fits(LEVELS[top], num1(avg))}`;
    if (top !== lastLevel) {
      lightCode("chase", ["chase", ["l1", "l2", "l3", "ram"][top]]);
      flash(avgEl);
      lastLevel = top;
    }
  }

  slider.addEventListener("valuechange", (e) => paint(Number((e as CustomEvent<{ value: number }>).detail.value)));
  paint(0);
}

/* ---------- 03 Rows or columns ---------- */
{
  const orderEl = byId("walk-order");
  const sizeEl = byId("walk-size");
  const grid = byId("walk-grid");
  const dims = byId("walk-dims");
  const readsEl = byId("walk-reads");
  const hitsEl = byId("walk-hits");
  const avgEl = byId("walk-avg");
  const totalEl = byId("walk-total");
  const status = byId("walk-status");
  const memo = new Map<string, Walk>();
  let order: "rows" | "cols" = "rows";
  let n = 64;

  grid.innerHTML = Array.from({ length: CORNER_ROWS * CORNER_COLS }, () => "<i></i>").join("");
  const cells = [...grid.children] as HTMLElement[];

  const get = (size: number, o: "rows" | "cols") => {
    const key = `${size}|${o}`;
    let w = memo.get(key);
    if (!w) {
      w = walk(size, o);
      memo.set(key, w);
    }
    return w;
  };

  function paint() {
    const w = get(n, order);
    const rowsAvg = avgNs(get(n, "rows"));
    const colsAvg = avgNs(get(n, "cols"));
    const avg = avgNs(w);
    const reads = n * n;
    w.corner.forEach((lvl, i) => (cells[i].dataset.level = String(lvl)));
    dims.textContent = `${n} × ${n}`;
    readsEl.textContent = formatNumber(reads);
    hitsEl.textContent = `${Math.round((w.counts[0] / w.reads) * 100)}%`;
    avgEl.textContent = `${num1(avg)} ns`;
    totalEl.textContent = T.walk.estimate(num1((avg * reads) / 1e6));
    const ratio = colsAvg / rowsAvg;
    const x = num1(ratio);
    if (ratio < 1.05) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.walk.same}`;
    } else if (order === "cols") {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${T.walk.slower(x)}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("zap")}${T.walk.faster(x)}`;
    }
    lightCode("walk", order);
    flash(totalEl);
  }

  orderEl.addEventListener("valuechange", (e) => {
    order = segValue(e) === "cols" ? "cols" : "rows";
    paint();
  });
  sizeEl.addEventListener("valuechange", (e) => {
    n = Number(segValue(e) ?? n);
    paint();
  });
  paint();
}
