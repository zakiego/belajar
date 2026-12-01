import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { CACHE_MS, DB_LIMIT, DB_MS, KEY, newWorld, read, stampede, tick, ttlLeft, write } from "./aside";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const ms = (n: number) => `${formatNumber(Math.round(n * 10) / 10)} ms`;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;
const json = (price: number) => esc(JSON.stringify({ id: 42, name: "Mug", price }));

/* ---------- 01 Miss, fill, hit ---------- */
{
  const root = byId("flow-aside");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const light = (tag: string | null) => {
    lightCode("read", tag);
    lightCode("write", tag);
  };
  // What Redis holds for product:42 right now
  const redisView = (price: number | null, ttl = 60) =>
    `${label("Redis", ` <b>${KEY}</b>`)}<div class="compare" style="margin-top:0">${
      price === null
        ? `<div><span class="lab">${KEY}</span><span class="val ca-muted">${F.nil}</span></div>`
        : `<div><span class="lab">${KEY}</span><span class="val">${json(price)}</span></div>
           <div><span class="lab">${F.ttl}</span><span class="val">${ttl} s</span></div>`
    }</div>`;
  const timing = (where: string, took: number) =>
    `<div class="compare reveal" style="margin-top:16px"><div><span class="lab">${F.took}</span><span class="val">${where} · ${ms(took)}</span></div></div>`;

  const steps: Step[] = [
    {
      caption: F.needs,
      button: F.checkCache,
      enter() {
        light(null);
        flow.active("app");
        panel.innerHTML = `${label("GET /products/42")}<pre class="ca-wire">getProduct(42)</pre>`;
      },
    },
    {
      pending: F.asking,
      caption: F.miss,
      button: F.readDb,
      async enter(ctx) {
        light("check");
        flow.active("app");
        panel.innerHTML = redisView(null);
        await flow.move(ctx, "app", "redis", `GET ${KEY}`);
        flow.active("redis");
        await flow.move(ctx, "redis", "app", "nil", "bad");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.missRow));
      },
    },
    {
      pending: F.querying,
      caption: F.dbAnswers,
      button: F.fill,
      async enter(ctx) {
        light("db");
        flow.active("app");
        panel.innerHTML = `${label(T.page.database)}<pre class="ca-wire">SELECT * FROM products WHERE id = 42</pre>`;
        await flow.move(ctx, "app", "db", "SELECT …", "token");
        flow.active("db");
        await ctx.wait(600);
        await flow.move(ctx, "db", "app", "1 row", "ok");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", `<pre class="ca-wire reveal" style="margin-top:12px">${json(20)}</pre>${timing(T.page.database, DB_MS)}`);
      },
    },
    {
      pending: F.filling,
      caption: F.filled,
      button: F.askAgain,
      async enter(ctx) {
        light("fill");
        flow.active("app");
        panel.innerHTML = redisView(null);
        await flow.move(ctx, "app", "redis", `SET ${KEY} EX 60`, "token");
        flow.active("redis");
        panel.innerHTML = redisView(20);
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.filledRow));
      },
    },
    {
      pending: F.asking,
      caption: F.hit,
      button: F.update,
      async enter(ctx) {
        light("hit");
        flow.active("app");
        panel.innerHTML = redisView(20, 52);
        await flow.move(ctx, "app", "redis", `GET ${KEY}`);
        flow.active("redis");
        await flow.move(ctx, "redis", "app", "$20", "ok");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", `${timing("Redis", CACHE_MS)}${row(true, "zap", F.hitRow)}`);
      },
    },
    {
      pending: F.writing,
      caption: F.written,
      button: F.startOver,
      async enter(ctx) {
        light("write");
        flow.active("app");
        panel.innerHTML = `${label(T.page.database)}<pre class="ca-wire">UPDATE products SET price = 18 WHERE id = 42</pre>`;
        await flow.move(ctx, "app", "db", "UPDATE …", "token");
        flow.active("db");
        light("del");
        await flow.move(ctx, "app", "redis", `DEL ${KEY}`, "bad");
        flow.active("redis");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${redisView(null)}</div>${row(true, "check", F.deletedRow)}`);
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      flow.node("db").toggleAttribute("data-dim", i === 4);
    },
  }).go(0);
}

/* ---------- 02 Read, write, and let time pass ---------- */
{
  const P = T.play;
  const w = newWorld();
  const redisBody = byId("ca-redis-body");
  const dbBody = byId("ca-db-body");
  const clockEl = byId("ca-clock");
  const lastEl = byId("ca-last");
  const statsEl = byId("ca-stats");
  const status = byId("ca-status");
  let ttl: number | null = 60;
  let invalidate = true;

  const say = (ok: boolean, icon: IconName, text: string) => {
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(icon)}${esc(text)}`;
  };
  const light = (read: string | string[] | null, write: string | string[] | null) => {
    lightCode("play-read", read);
    lightCode("play-write", write);
  };

  function paint() {
    clockEl.textContent = `t = ${w.now} s`;
    const left = ttlLeft(w);
    redisBody.innerHTML = w.cache
      ? `<p class="ca-key">${KEY}</p><p class="ca-val${w.cache.price !== w.dbPrice ? " ca-stale" : ""}">$${w.cache.price}</p><p class="ca-sub">${left === null ? P.forever : P.expiresIn(left)}</p>`
      : `<p class="ca-key">${KEY}</p><p class="ca-val ca-muted">${T.flow.nil}</p><p class="ca-sub">${P.nothing}</p>`;
    dbBody.innerHTML = `<p class="ca-key">products.id = 42</p><p class="ca-val">$${w.dbPrice}</p><p class="ca-sub">${T.flow.price}</p>`;
    statsEl.textContent = `${P.stats(w.hits, w.misses)}${w.stale ? `, ${P.staleCount(w.stale)}` : ""}`;
  }

  byId("ca-ttl").addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    ttl = v === "none" ? null : Number(v ?? 60);
  });
  byId("ca-mode").addEventListener("valuechange", (e) => {
    invalidate = (e as CustomEvent<{ value: string | null }>).detail.value !== "leave";
  });

  byId("ca-read").addEventListener("action", () => {
    const r = read(w, ttl);
    paint();
    lastEl.innerHTML = `
      <div><span class="lab">GET</span><span class="val ${r.hit ? "ca-ok" : "ca-warn"}">${r.hit ? P.hit : P.miss}</span></div>
      <div><span class="lab">${T.flow.took}</span><span class="val">${ms(r.ms)}</span></div>
      <div><span class="lab">${P.readerLabel}</span><span class="val${r.stale ? " bad" : ""}">$${r.price}</span></div>`;
    flash(lastEl);
    if (r.stale) say(false, "warning", P.staleMsg(r.price, w.dbPrice));
    else if (r.hit) say(true, "zap", P.hitMsg(ms(r.ms)));
    else say(true, "database", P.missMsg(ms(r.ms)));
    light(r.hit ? ["check", "hit"] : ["check", "db", "fill"], null);
  });
  byId("ca-write").addEventListener("action", () => {
    const price = Math.max(1, w.dbPrice - 1);
    const { deleted } = write(w, price, invalidate);
    paint();
    if (!invalidate && w.cache) say(false, "warning", ttl === null ? P.noTtlStale : P.leftAlone(price));
    else if (deleted) say(true, "check", P.deleted(price));
    else say(true, "check", P.nothingToDelete(price));
    light(null, invalidate ? ["write", "del"] : "write");
  });
  byId("ca-wait").addEventListener("action", () => {
    const { expired } = tick(w, 30);
    paint();
    flash(clockEl);
    say(true, "clock", expired ? P.expired : P.later);
    light(null, null);
  });

  paint();
  lastEl.innerHTML = `<div><span class="lab">GET</span><span class="val ca-muted">-</span></div>`;
  status.className = "status";
  status.textContent = P.start;
}

/* ---------- 03 A hot key expires ---------- */
{
  const S = T.stampede;
  const nVal = byId("st-n-val");
  const countEl = byId("st-count");
  const bar = byId("st-bar");
  const dots = byId("st-dots");
  const stats = byId("st-stats");
  const status = byId("st-status");
  const MAX = 200;
  let n = 20;
  let lock = false;
  let last = "";

  dots.innerHTML = Array.from({ length: MAX }, () => `<span class="ca-dot"></span>`).join("");
  const dotEls = [...dots.children] as HTMLElement[];
  dots.parentElement!.style.setProperty("--limit", String(DB_LIMIT / MAX));

  function paint() {
    const s = stampede(n, lock);
    nVal.textContent = String(n);
    countEl.textContent = S.queries(s.dbQueries);
    bar.style.transform = `scaleX(${s.dbQueries / MAX})`;
    bar.classList.toggle("over", s.overloaded);
    // One square per reader: lit red if it went to the database, green if it waited for the refill
    dotEls.forEach((d, k) => {
      d.className = k >= n ? "ca-dot" : k < s.dbQueries ? `ca-dot db${k >= DB_LIMIT ? " queued" : ""}` : "ca-dot wait";
    });
    stats.innerHTML = `
      <div><span class="lab">${S.db}</span><span class="val${s.overloaded ? " bad" : ""}">${S.queries(s.dbQueries)}</span></div>
      <div><span class="lab">${S.readers}</span><span class="val">${s.waited ? S.waited(s.waited) : "-"}</span></div>
      <div><span class="lab">${S.slowest}</span><span class="val${s.overloaded ? " bad" : ""}">${ms(s.slowest)}</span></div>`;
    const kind = lock ? "ok" : s.overloaded ? "overloaded" : "fine";
    status.className = `status ${kind === "overloaded" ? "bad" : "ok"}`;
    status.innerHTML = `${svg(kind === "overloaded" ? "warning" : "check")}${S[kind]}`;
    const tag = lock ? "on" : "off";
    if (tag !== last) {
      lightCode("lock", tag);
      last = tag;
    }
  }

  byId("st-n").addEventListener("valuechange", (e) => {
    n = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  byId("st-lock").addEventListener("valuechange", (e) => {
    lock = (e as CustomEvent<{ value: string | null }>).detail.value === "on";
    paint();
  });
  paint();
}
