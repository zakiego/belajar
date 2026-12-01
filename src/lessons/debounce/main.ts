import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import { debounce, replay, saved, throttle, type Call, type Key } from "./timing";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const ms = (n: number) => `${formatNumber(Math.round(n))} ms`;
const px = (n: number) => `${formatNumber(Math.round(n))} px`;
const quoted = (v: string) => esc(JSON.stringify(v));

/* ---------- 01 Five keys, three ways to search ---------- */
{
  const root = byId("flow-keys");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const tl = byId("db-tl");
  const F = T.flow;
  const WAIT = 300;
  const SPAN = 1000;
  // The walk-through plays the real timing at half speed
  const SLOW = 2;
  const TIMES = [0, 120, 260, 380, 520];
  const KEYS: Key[] = TIMES.map((t, k) => ({ t, value: "shoes".slice(0, k + 1) }));
  const raw = replay(KEYS, "raw", WAIT, SPAN);
  const deb = replay(KEYS, "debounce", WAIT, SPAN);
  const thr = replay(KEYS, "throttle", WAIT, SPAN);
  const last = (calls: Call[]) => calls[calls.length - 1].t;

  const light = (search: string | string[] | null, impl: string | null) => {
    lightCode("db-search", search);
    lightCode("db-debounce", impl);
  };
  const pct = (t: number) => (t / SPAN) * 100;
  const delayStyle = (d: number | null) => (d === null ? "" : `;--d:${d}ms`);

  // A mark on a lane at time t. With a delay it rises in, without one it's already there.
  const at = (t: number, inner: string, d: number | null) =>
    `<span class="db-at${d === null ? "" : " reveal"}" style="left:${pct(t)}%${delayStyle(d)}">${inner}</span>`;
  const keyMarks = KEYS.map((k) => at(k.t, `<span class="db-key">${esc(k.value.slice(-1))}</span>`, null)).join("");
  const dots = (calls: Call[], delay: ((c: Call) => number) | null, cls = "") =>
    calls.map((c) => at(c.t, `<span class="db-dot ${cls}"></span>`, delay ? delay(c) : null)).join("");
  // A timer or window from `from` to `to`. "grow" fills it left to right over `dur`, like a clock running.
  const bar = (from: number, to: number, cls: string, d: number | null = null, dur = 0) =>
    `<span class="db-bar ${cls}" style="left:${pct(from)}%;width:calc(${pct(to - from)}% - 3px)${delayStyle(d)}${d === null ? "" : `;--dur:${dur}ms`}"></span>`;
  const row = (lab: string, inner: string) => `<div class="db-row"><span class="db-lab">${lab}</span><div class="db-lane">${inner}</div></div>`;
  const scale = `<div class="db-row"><span></span><div class="db-lane db-scale">${[0, 250, 500, 750, 1000]
    .map((t) => `<span style="left:${pct(t)}%">${t === SPAN ? ms(t) : t}</span>`)
    .join("")}</div></div>`;
  const draw = (rows: [string, string][]) => {
    tl.innerHTML = rows.map(([lab, inner]) => row(lab, inner)).join("") + scale;
  };

  const callList = (calls: Call[], delay: ((c: Call) => number) | null) =>
    `<ol class="db-calls">${calls
      .map(
        (c) =>
          `<li${delay ? ` class="reveal" style="--d:${delay(c)}ms"` : ""}><span class="db-t">${ms(c.t)}</span><span>search(${quoted(c.value)})</span></li>`,
      )
      .join("")}</ol>`;
  const atRealTime = (c: Call) => c.t * SLOW;

  const steps: Step[] = [
    {
      caption: F.intro,
      button: F.searchEvery,
      enter() {
        light(null, null);
        draw([[F.keys, keyMarks], [F.timer, ""], [F.search, ""]]);
        panel.innerHTML = `${label(F.requests)}<p class="db-none">${F.noneYet}</p>`;
      },
    },
    {
      pending: F.typing,
      caption: F.fiveRequests(raw.calls.length),
      button: F.debounceIt,
      async enter(ctx) {
        light("raw", null);
        draw([[F.keys, keyMarks], [F.timer, ""], [F.search, dots(raw.calls, atRealTime)]]);
        panel.innerHTML = `${label(F.requests, ` <b>${raw.calls.length}</b>`)}${callList(raw.calls, atRealTime)}`;
        await ctx.wait(last(raw.calls) * SLOW + 700);
      },
    },
    {
      pending: F.typing,
      caption: F.restarts,
      button: F.waitPause,
      async enter(ctx) {
        light("debounce", "reset");
        const bars = deb.timers
          .map((tm) =>
            tm.fired
              ? bar(tm.start, tm.start + WAIT, "ghost reveal", tm.start * SLOW)
              : bar(tm.start, tm.end, "cut grow", tm.start * SLOW, (tm.end - tm.start) * SLOW),
          )
          .join("");
        draw([[F.keys, keyMarks], [F.timer, bars], [F.search, ""]]);
        const rows = deb.timers
          .map((tm, k) => {
            const end = tm.fired
              ? `<span class="run reveal" style="--d:${tm.start * SLOW}ms">${F.running}</span>`
              : `<span class="bad reveal" style="--d:${tm.end * SLOW}ms">${F.cancelledAt(ms(tm.end))}</span>`;
            return `<li class="reveal" style="--d:${tm.start * SLOW}ms"><span class="db-t">${ms(tm.start)}</span><span>${esc(F.timerFor(KEYS[k].value))}</span>${end}</li>`;
          })
          .join("");
        panel.innerHTML = `${label(F.timers)}<ol class="db-calls">${rows}</ol>`;
        await ctx.wait(TIMES[TIMES.length - 1] * SLOW + 700);
      },
    },
    {
      pending: F.waiting,
      caption: F.firesOnce,
      button: F.tryThrottle,
      async enter(ctx) {
        light("debounce", "fire");
        const run = WAIT * SLOW;
        const bars = deb.timers
          .map((tm) => (tm.fired ? bar(tm.start, tm.end, "done grow", 0, run) : bar(tm.start, tm.end, "cut")))
          .join("");
        draw([[F.keys, keyMarks], [F.timer, bars], [F.search, dots(deb.calls, () => run, "ok")]]);
        panel.innerHTML = `${label(F.requests, ` <b>${deb.calls.length}</b>`)}${callList(deb.calls, () => run)}`;
        await ctx.wait(run + 700);
      },
    },
    {
      pending: F.typing,
      caption: F.throttleRuns,
      button: F.compareAll,
      async enter(ctx) {
        light("throttle", null);
        const windows = thr.calls.map((c) => bar(c.t, c.t + WAIT, "win grow", c.t * SLOW, WAIT * SLOW)).join("");
        draw([[F.keys, keyMarks], [F.window, windows], [F.search, dots(thr.calls, atRealTime, "ok")]]);
        const skipped = KEYS.filter((k) => !thr.calls.some((c) => c.value === k.value)).map((k) => `“${k.value}”`);
        const end = last(thr.calls) * SLOW + 600;
        panel.innerHTML = `${label(F.requests, ` <b>${thr.calls.length}</b>`)}${callList(thr.calls, atRealTime)}${
          skipped.length ? `<div class="check-row bad reveal" style="--d:${end}ms">${svg("x")}${esc(F.skipped(skipped.join(", ")))}</div>` : ""
        }`;
        await ctx.wait(end + 400);
      },
    },
    {
      caption: F.summary,
      button: F.startOver,
      enter() {
        light(["debounce", "throttle"], null);
        draw([
          [F.eachKey, dots(raw.calls, null)],
          ["debounce", dots(deb.calls, null, "ok")],
          ["throttle", dots(thr.calls, null, "ok")],
        ]);
        const line = (lab: string, calls: Call[], withSaved: boolean) =>
          `<div><span class="lab">${lab}</span><span class="val">${[
            F.calls(calls.length),
            ...(withSaved ? [F.fewer(saved(calls.length, KEYS.length))] : []),
            F.firstAt(ms(calls[0].t)),
          ].join(" · ")}</span></div>`;
        panel.innerHTML = `${label(F.callsFor)}<div class="compare db-sum">${line(F.eachKey, raw.calls, false)}${line("debounce", deb.calls, true)}${line("throttle", thr.calls, true)}</div>
          <div class="check-row ok reveal">${svg("zap")}${F.useWhen}</div>`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Type and watch the calls ---------- */
{
  const PX = 0.1; // lane pixels per millisecond
  const KEEP = 12000; // marks older than this leave the DOM
  const input = byId("db-input") as HTMLInputElement;
  const slider = byId("db-wait");
  const waitEl = byId("db-wait-now");
  const status = byId("db-live-status");
  const debGot = byId("db-got-deb");
  const thrGot = byId("db-got-thr");
  type Lane = "raw" | "deb" | "thr";
  const LANES: Lane[] = ["raw", "deb", "thr"];
  const strips = Object.fromEntries(LANES.map((l) => [l, byId(`db-lane-${l}`).querySelector<HTMLElement>(".db-strip")!])) as Record<Lane, HTMLElement>;
  const countEls = Object.fromEntries(LANES.map((l) => [l, byId(`db-n-${l}`)])) as Record<Lane, HTMLElement>;
  const t0 = performance.now();
  let wait = 300;
  let n: Record<Lane, number> = { raw: 0, deb: 0, thr: 0 };
  let debLast: string | null = null;
  let thrSent: string[] = [];
  let pendingBar: HTMLElement | null = null;
  let pendingAt = 0;
  let inInput = false;
  let gen = 0;
  let onDeb = (_v: string) => {};
  let onThr = (_v: string) => {};
  let until = 0;
  let running = false;

  // Marks sit at a fixed spot on a strip. The strip slides left as time passes, so nothing else moves.
  const x = (t: number) => (t - t0) * PX;
  function add(lane: Lane, html: string) {
    strips[lane].insertAdjacentHTML("beforeend", html);
    return strips[lane].lastElementChild as HTMLElement;
  }
  const point = (t: number, cls = "") => `<span class="db-pt ${cls}" data-t="${t}" style="left:${x(t)}px"></span>`;
  const span = (t: number, len: number, cls: string) => `<span class="db-span ${cls}" data-t="${t + len}" style="left:${x(t)}px;width:${len * PX}px"></span>`;

  function frame() {
    const now = performance.now();
    const shift = `translateX(${-x(now)}px)`;
    LANES.forEach((l) => (strips[l].style.transform = shift));
    if (now < until) requestAnimationFrame(frame);
    else running = false;
  }
  // Keeps the lanes moving until the newest mark has scrolled out of view, then stops.
  function kick() {
    until = performance.now() + 5000 + wait;
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }
  function prune(now: number) {
    LANES.forEach((l) =>
      strips[l].querySelectorAll<HTMLElement>("[data-t]").forEach((el) => {
        if (Number(el.dataset.t) < now - KEEP) el.remove();
      }),
    );
  }

  function paint() {
    LANES.forEach((l) => (countEls[l].textContent = String(n[l])));
    debGot.textContent = debLast === null ? T.live.none : `search(${JSON.stringify(debLast)})`;
    thrGot.textContent = thrSent.length ? thrSent.map((v) => JSON.stringify(v)).join(" → ") : T.live.none;
    if (!n.raw) {
      status.className = "status";
      status.textContent = T.live.idle;
      return;
    }
    status.className = "status ok";
    status.innerHTML = `${svg("zap")}${T.live.saved(saved(n.deb, n.raw), saved(n.thr, n.raw))}`;
  }

  function build() {
    const g = ++gen;
    onDeb = debounce((value: string) => {
      if (g !== gen) return;
      const now = performance.now();
      n.deb++;
      debLast = value;
      pendingBar?.classList.replace("pending", "done");
      pendingBar = null;
      add("deb", point(now, "ok"));
      flash(debGot);
      paint();
      kick();
    }, wait);
    onThr = throttle((value: string) => {
      if (g !== gen) return;
      const now = performance.now();
      n.thr++;
      thrSent = [...thrSent, value].slice(-3);
      add("thr", span(now, wait, "win") + point(now, "ok"));
      if (!inInput) lightCode("db-throttle", "trail");
      flash(thrGot);
      paint();
      kick();
    }, wait);
  }

  function reset() {
    LANES.forEach((l) => (strips[l].innerHTML = ""));
    n = { raw: 0, deb: 0, thr: 0 };
    debLast = null;
    thrSent = [];
    pendingBar = null;
    build();
    lightCode("db-throttle", null);
    paint();
  }

  input.addEventListener("input", () => {
    const now = performance.now();
    n.raw++;
    add("raw", point(now));
    // the waiting debounce timer is cancelled here: cut its bar where it stopped
    if (pendingBar) {
      pendingBar.style.width = `${(now - pendingAt) * PX}px`;
      pendingBar.classList.replace("pending", "cut");
    }
    pendingBar = add("deb", span(now, wait, "pending"));
    pendingAt = now;
    const before = n.thr;
    inInput = true;
    onDeb(input.value);
    onThr(input.value);
    inInput = false;
    lightCode("db-throttle", n.thr > before ? "lead" : "wait");
    prune(now);
    paint();
    kick();
  });
  slider.addEventListener("valuechange", (e) => {
    const v = Number((e as CustomEvent<{ value: number }>).detail.value);
    if (v === wait) return;
    wait = v;
    waitEl.textContent = ms(v);
    reset();
  });
  frame();
  reset();
}

/* ---------- 03 Scroll a long feed ---------- */
{
  const THROTTLE_MS = 100;
  const END_MS = 200;
  type Mode = "both" | "lead";
  const box = byId("db-feed");
  const modeEl = byId("db-mode");
  const rawBar = byId("db-bar-raw");
  const thrBar = byId("db-bar-thr");
  const rawEl = byId("db-sc-raw");
  const thrEl = byId("db-sc-thr");
  const endEl = byId("db-sc-end");
  const seenEl = byId("db-sc-seen");
  const status = byId("db-sc-status");
  let mode: Mode = "both";
  let n = { raw: 0, thr: 0, end: 0 };
  let seen = 0;
  let scrolling = false;
  let gen = 0;
  let onScroll = () => {};
  let onEnd = () => {};

  const codeName = () => `db-scroll-${mode}`;
  const progress = () => {
    const max = box.scrollHeight - box.clientHeight;
    return max > 0 ? Math.min(1, box.scrollTop / max) : 0;
  };
  const setBar = (el: HTMLElement) => (el.style.transform = `scaleX(${progress()})`);

  function paint() {
    rawEl.textContent = formatNumber(n.raw);
    thrEl.textContent = T.scroll.throttledVal(n.thr, saved(n.thr, n.raw));
    endEl.textContent = formatNumber(n.end);
    seenEl.textContent = T.scroll.seenVal(px(seen), px(box.scrollTop));
  }
  function setStatus(kind: "" | "ok" | "bad", html: string) {
    status.className = `status ${kind}`;
    status.innerHTML = html;
  }

  function build() {
    const g = ++gen;
    onScroll = throttle(
      () => {
        if (g !== gen) return;
        n.thr++;
        seen = box.scrollTop;
        setBar(thrBar);
        paint();
      },
      THROTTLE_MS,
      { trailing: mode === "both" },
    );
    onEnd = debounce(() => {
      if (g !== gen) return;
      n.end++;
      scrolling = false;
      paint();
      lightCode(codeName(), "ended");
      const now = box.scrollTop;
      if (Math.round(seen) === Math.round(now)) setStatus("ok", `${svg("check")}${T.scroll.caught(px(now))}`);
      else setStatus("bad", `${svg("x")}${T.scroll.missed(px(seen), px(now))}`);
    }, END_MS);
  }

  function reset() {
    n = { raw: 0, thr: 0, end: 0 };
    seen = box.scrollTop;
    scrolling = false;
    setBar(rawBar);
    setBar(thrBar);
    build();
    lightCode(codeName(), null);
    setStatus("", T.scroll.idle);
    paint();
  }

  box.addEventListener(
    "scroll",
    () => {
      n.raw++;
      setBar(rawBar);
      onScroll();
      onEnd();
      if (!scrolling) {
        scrolling = true;
        lightCode(codeName(), "throttle");
        setStatus("", T.scroll.scrolling);
      }
      paint();
    },
    { passive: true },
  );
  modeEl.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if ((v !== "both" && v !== "lead") || v === mode) return;
    mode = v;
    document.querySelectorAll<HTMLElement>("#scroll [data-variant]").forEach((el) => (el.hidden = el.dataset.variant !== v));
    reset();
  });
  byId("db-sc-reset").addEventListener("action", reset);
  reset();
}
