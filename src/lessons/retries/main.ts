import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, label, short } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;

/* ---------- 01 Retry with exponential backoff ---------- */
{
  const root = byId("flow-retry");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (tag: string | string[] | null) => lightCode("retry", tag);
  const SPAN = 8;
  // Each attempt: when it starts (simulated seconds), the wait before it, and what comes back.
  const ATTEMPTS = [
    { t: 0, wait: 0, ok: false, packet: "503", text: "503 Service Unavailable" },
    { t: 1, wait: 1, ok: false, packet: "", text: T.retry.timedOut },
    { t: 3, wait: 2, ok: false, packet: "503", text: "503 Service Unavailable" },
    { t: 7, wait: 4, ok: true, packet: "200 OK", text: "200 OK" },
  ];
  const pct = (t: number) => (t / SPAN) * 100;

  const dot = (k: number, fresh: boolean) => {
    const a = ATTEMPTS[k];
    return `<span class="rt-pin" style="left:${pct(a.t)}%"><span class="rt-dot ${a.ok ? "ok" : "bad"}${fresh ? " reveal" : ""}">${k + 1}</span></span>`;
  };
  const wait = (k: number, filled: boolean) => {
    const a = ATTEMPTS[k];
    const from = a.t - a.wait;
    return `<span class="rt-wait" data-wait="${k}" style="left:${pct(from)}%;width:${pct(a.wait)}%"><i class="rt-fill" style="transform:scaleX(${filled ? 1 : 0})"></i><span class="rt-wait-label">${T.retry.wait(a.wait)}</span></span>`;
  };
  const row = (k: number, fresh: boolean) => {
    const a = ATTEMPTS[k];
    return `<div class="check-row ${a.ok ? "ok" : "bad"}${fresh ? " reveal" : ""}">${svg(a.ok ? "check" : "x")}<span class="rt-at">${T.retry.at(k + 1, a.t)}</span>${a.text}</div>`;
  };

  // Draws attempts before `done` as finished. If `pending` is set, its wait bar is drawn empty.
  function draw(done: number, pending: number | null) {
    const parts: string[] = [];
    for (let k = 1; k < done; k++) parts.push(wait(k, true));
    if (pending !== null && pending > 0) parts.push(wait(pending, false));
    for (let k = 0; k < done; k++) parts.push(dot(k, false));
    const ticks = [0, 2, 4, 6, 8].map((t) => `<span style="left:${pct(t)}%">${t}s</span>`).join("");
    const rows = Array.from({ length: done }, (_, k) => row(k, false)).join("");
    panel.innerHTML = `${label(T.retry.timeline, `<span class="rt-hint">${T.retry.simulated}</span>`)}
      <div class="rt-timeline"><div class="rt-track" data-track>${parts.join("")}</div><div class="rt-ticks" aria-hidden="true">${ticks}</div></div>
      <div class="rt-log" data-log>${rows}</div>`;
  }

  function attemptStep(k: number, caption: string, button: string): Step {
    const a = ATTEMPTS[k];
    return {
      pending: k === 0 ? T.retry.calling : T.retry.waiting(a.wait),
      caption,
      button,
      async enter(ctx) {
        flow.active("client");
        draw(k, k);
        if (k > 0) {
          light("wait");
          const bar = panel.querySelector<HTMLElement>(`[data-wait="${k}"]`)!;
          const fill = bar.querySelector<HTMLElement>(".rt-fill")!;
          await ctx.animate(fill, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 600 + a.wait * 400, easing: "linear", fill: "forwards" });
          fill.style.transform = "scaleX(1)";
          bar.classList.add("done");
        }
        light("call");
        await flow.move(ctx, "client", "service", `GET /orders #${k + 1}`, "token");
        flow.active("service");
        if (a.packet) {
          await flow.move(ctx, "service", "client", a.packet, a.ok ? "ok" : "bad");
        } else {
          await ctx.wait(900);
        }
        flow.active("client");
        light(a.ok ? "ok" : "fail");
        panel.querySelector("[data-track]")!.insertAdjacentHTML("beforeend", dot(k, true));
        panel.querySelector("[data-log]")!.insertAdjacentHTML("beforeend", row(k, true));
        if (a.ok) panel.insertAdjacentHTML("beforeend", `<p class="rt-sum reveal">${T.retry.summary}</p>`);
      },
    };
  }

  const steps: Step[] = [
    {
      caption: T.retry.badMinute,
      button: T.retry.sendFirst,
      enter() {
        light(null);
        flow.active(null);
        draw(0, null);
      },
    },
    attemptStep(0, T.retry.busy, T.retry.wait1),
    attemptStep(1, T.retry.noAnswer, T.retry.wait2),
    attemptStep(2, T.retry.again, T.retry.wait4),
    attemptStep(3, T.retry.through, T.retry.startOver),
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Many clients, with and without jitter ---------- */
{
  const CLIENTS = 60;
  const CAP = 8;
  const TICK = 250;
  const COLS = 64;
  const herd = byId("herd");
  const cap = byId("herd-cap");
  const stats = byId("herd-stats");
  const status = byId("herd-status");
  const failVal = byId("fail-val");
  const baseVal = byId("base-val");
  const maxVal = byId("max-val");
  const opts = { fail: 20, base: 500, max: 4, jitter: false };

  // Seeded, so the same settings always draw the same chart.
  function seeded(seed: number) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Every client calls at once, right as the service comes back. The service answers at most
  // CAP calls per tick; the rest fail as overloaded. Failed calls retry with backoff.
  function simulate() {
    const rand = seeded(7);
    const queue: number[][] = [Array(CLIENTS).fill(1)];
    const ok: number[] = [];
    const bad: number[] = [];
    let gaveUp = 0;
    let lastOk = 0;
    for (let b = 0; b < queue.length; b++) {
      const calls = queue[b] ?? [];
      ok[b] = 0;
      bad[b] = 0;
      calls.forEach((attempt, i) => {
        const served = i < CAP;
        if (served && rand() * 100 >= opts.fail) {
          ok[b]++;
          lastOk = b;
          return;
        }
        bad[b]++;
        if (attempt >= opts.max) {
          gaveUp++;
          return;
        }
        const delay = opts.base * 2 ** (attempt - 1);
        const at = b * TICK + (opts.jitter ? rand() * delay : delay);
        const nb = Math.max(b + 1, Math.floor(at / TICK));
        (queue[nb] ??= []).push(attempt + 1);
      });
    }
    const totals = ok.map((n, b) => n + bad[b]);
    return {
      ok,
      bad,
      gaveUp,
      done: CLIENTS - gaveUp,
      peak: Math.max(0, ...totals.slice(1)),
      total: totals.reduce((s, n) => s + n, 0),
      lastOk: ((lastOk + 1) * TICK) / 1000,
    };
  }

  herd.insertAdjacentHTML(
    "beforeend",
    Array.from({ length: COLS }, () => `<div class="rt-col"><i class="all" style="--h:0"></i><i class="ok" style="--h:0"></i></div>`).join(""),
  );
  cap.style.setProperty("--cap", `${(CAP / CLIENTS) * 100}%`);
  const cols = [...herd.querySelectorAll<HTMLElement>(".rt-col")];

  function paint() {
    const r = simulate();
    failVal.textContent = `${opts.fail}%`;
    baseVal.textContent = `${opts.base / 1000}s`;
    maxVal.textContent = String(opts.max);
    cols.forEach((col, b) => {
      const okN = r.ok[b] ?? 0;
      const total = okN + (r.bad[b] ?? 0);
      col.querySelector<HTMLElement>(".all")!.style.setProperty("--h", String(total / CLIENTS));
      col.querySelector<HTMLElement>(".ok")!.style.setProperty("--h", String(okN / CLIENTS));
    });
    stats.innerHTML = [
      [T.herd.answered, T.herd.of(r.done, CLIENTS)],
      [T.herd.gaveUp, String(r.gaveUp)],
      [T.herd.burst, T.herd.calls(r.peak)],
      [T.herd.total, String(r.total)],
    ]
      .map(([k, v]) => `<div><span class="lab">${k}</span><span class="val">${v}</span></div>`)
      .join("");
    status.className = `status ${r.gaveUp ? "bad" : "ok"}`;
    status.innerHTML = r.gaveUp
      ? `${svg("x")}${T.herd.clientsGaveUp(r.gaveUp, opts.max)}`
      : `${svg("check")}${T.herd.allThrough(r.lastOk)}`;
    lightCode("backoff", ["exp", opts.jitter ? "jitter" : "nojitter", "max", r.gaveUp ? "giveup" : "ok"]);
  }

  const onSlide = (id: string, key: "fail" | "base" | "max") =>
    byId(id).addEventListener("valuechange", (e) => {
      opts[key] = Number((e as CustomEvent<{ value: number }>).detail.value);
      paint();
    });
  onSlide("fail-slider", "fail");
  onSlide("base-slider", "base");
  onSlide("max-slider", "max");
  byId("jitter-input").addEventListener("valuechange", (e) => {
    opts.jitter = (e as CustomEvent<{ value: string | null }>).detail.value === "on";
    paint();
  });
  paint();
}

/* ---------- 03 Which errors to retry ---------- */
{
  type Kind = "503" | "timeout" | "429" | "400" | "401";
  type Try = [string, "ok" | "bad" | "wait"];
  const CASES: Record<Kind, { body: string; retry: boolean; tag: string; tries: Try[]; verdict: string }> = {
    "503": {
      body: "HTTP/1.1 503 Service Unavailable\nRetry-After: 1",
      retry: true,
      tag: "5xx",
      tries: [["#1 503", "bad"], [T.which.wait(1), "wait"], ["#2 503", "bad"], [T.which.wait(2), "wait"], ["#3 200", "ok"]],
      verdict: T.which.v503,
    },
    timeout: {
      body: T.which.nothingBack,
      retry: true,
      tag: "timeout",
      tries: [["#1 timeout", "bad"], [T.which.wait(1), "wait"], ["#2 200", "ok"]],
      verdict: T.which.vTimeout,
    },
    "429": {
      body: "HTTP/1.1 429 Too Many Requests\nRetry-After: 30",
      retry: true,
      tag: "429",
      tries: [["#1 429", "bad"], [T.which.wait(30), "wait"], ["#2 200", "ok"]],
      verdict: T.which.v429,
    },
    "400": {
      body: 'HTTP/1.1 400 Bad Request\n\n{ "error": "amount must be a number" }',
      retry: false,
      tag: "4xx",
      tries: [["#1 400", "bad"], ["#2 400", "bad"], ["#3 400", "bad"]],
      verdict: T.which.v400,
    },
    "401": {
      body: 'HTTP/1.1 401 Unauthorized\n\n{ "error": "token expired" }',
      retry: false,
      tag: "4xx",
      tries: [["#1 401", "bad"], ["#2 401", "bad"], ["#3 401", "bad"]],
      verdict: T.which.v401,
    },
  };
  const picker = byId("err-input");
  const bodyEl = byId("err-body");
  const triesEl = byId("err-tries");
  const status = byId("err-status");
  const note = byId("err-note");
  let kind: Kind = "503";

  function paint() {
    const c = CASES[kind];
    const [first, ...rest] = c.body.split("\n");
    bodyEl.innerHTML = `<span class="rt-status-line">${esc(first)}</span>${rest.length ? "\n" + esc(rest.join("\n")) : ""}`;
    triesEl.innerHTML = c.tries
      .map(([t, k], i) => `${i ? `<span class="rt-arrow" aria-hidden="true">${svg("arrow")}</span>` : ""}<span class="rt-chip ${k}">${esc(t)}</span>`)
      .join("");
    status.className = `status ${c.retry ? "ok" : "bad"}`;
    status.innerHTML = `${svg(c.retry ? "repeat" : "x")}${c.verdict}`;
    note.hidden = kind !== "timeout";
    lightCode("should", c.tag);
  }

  picker.addEventListener("valuechange", (e) => {
    kind = ((e as CustomEvent<{ value: string | null }>).detail.value ?? kind) as Kind;
    paint();
  });
  paint();
}

/* ---------- 04 Idempotency keys ---------- */
{
  const root = byId("flow-pay");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { key: "" };
  const light = (client: string | string[] | null, server: string | string[] | null) => {
    lightCode("pay-client", client);
    lightCode("pay-server", server);
  };

  const request = (key: string) =>
    `POST /charges${key ? `\nIdempotency-Key: <span class="rt-key">${esc(short(key, 18))}</span>` : ""}\n\n{ "amount": 2000 }`;
  const ledgerRows = (charges: number, freshFrom = charges) =>
    Array.from(
      { length: charges },
      (_, i) => `<div class="${i >= freshFrom ? "reveal" : ""}"><span class="lab">${T.pay.charge(i + 1)}</span><span class="amt">$20.00</span></div>`,
    ).join("") || `<p class="rt-empty">${T.pay.noCharges}</p>`;
  function view(key: string, order: number, charges: number, freshFrom?: number) {
    panel.innerHTML = `<div class="rt-pay">
      <div>${label(T.pay.request)}<pre class="json">${request(key)}</pre></div>
      <div>${label(T.pay.ledger, ` <b>${T.pay.order(order)}</b>`)}<div class="rt-ledger" data-ledger>${ledgerRows(charges, freshFrom)}</div></div>
    </div><div data-out></div>`;
  }
  const out = (html: string) => panel.querySelector("[data-out]")!.insertAdjacentHTML("beforeend", html);
  const addCharge = (n: number) => {
    panel.querySelector("[data-ledger]")!.innerHTML = ledgerRows(n, n - 1);
  };
  const lost = () => `<div class="check-row bad reveal">${svg("wifi")}${T.pay.lost}</div>`;

  const steps: Step[] = [
    {
      caption: T.pay.payNoKey,
      button: T.pay.pay20,
      enter() {
        light(null, null);
        flow.active("client");
        view("", 1042, 0);
      },
    },
    {
      pending: T.pay.paying,
      caption: T.pay.replyLost,
      button: T.pay.retry,
      async enter(ctx) {
        light("send", null);
        flow.active("client");
        view("", 1042, 0);
        await flow.move(ctx, "client", "api", "POST /charges", "token");
        flow.active("api");
        light("send", "charge");
        await flow.move(ctx, "api", "db", "insert $20");
        flow.active("db");
        addCharge(1);
        await flow.move(ctx, "api", "net", "201 Created", "ok");
        flow.active("net");
        out(lost());
      },
    },
    {
      pending: T.pay.retrying,
      caption: T.pay.chargedAgain,
      button: T.pay.tryKey,
      async enter(ctx) {
        light("send", null);
        flow.active("client");
        view("", 1042, 1);
        await flow.move(ctx, "client", "api", "POST /charges", "token");
        flow.active("api");
        light("send", ["check", "charge"]);
        await flow.move(ctx, "api", "db", "insert $20", "bad");
        flow.active("db");
        addCharge(2);
        await flow.move(ctx, "api", "client", "201 Created", "ok");
        flow.active("client");
        out(`<div class="check-row bad reveal">${svg("x")}${T.pay.chargedTwice}</div>`);
      },
    },
    {
      pending: T.pay.paying,
      caption: T.pay.newOrder,
      button: T.pay.retrySameKey,
      async enter(ctx) {
        light("key", null);
        flow.active("client");
        state.key = crypto.randomUUID();
        view(state.key, 1043, 0);
        await ctx.wait(500);
        light(["key", "send"], null);
        await flow.move(ctx, "client", "api", `key ${short(state.key, 8)}`, "token");
        flow.active("api");
        light(["key", "send"], ["check", "charge", "store"]);
        await flow.move(ctx, "api", "db", "insert $20");
        flow.active("db");
        addCharge(1);
        out(`<div class="check-row ok reveal">${svg("archive")}${T.pay.savesAnswer}</div>`);
        await flow.move(ctx, "api", "net", "201 Created", "ok");
        flow.active("net");
        out(lost());
      },
    },
    {
      pending: T.pay.retrying,
      caption: T.pay.sameKey,
      button: T.pay.startOver,
      async enter(ctx) {
        light(["key", "send"], null);
        flow.active("client");
        view(state.key, 1043, 1);
        await flow.move(ctx, "client", "api", `key ${short(state.key, 8)}`, "token");
        flow.active("api");
        light(["key", "send"], ["check", "replay"]);
        await ctx.wait(700);
        out(`<div class="check-row ok reveal">${svg("check")}${T.pay.seenKey}</div>`);
        await flow.move(ctx, "api", "client", "201 Created", "ok");
        flow.active("client");
        out(`<div class="check-row ok reveal">${svg("check")}${T.pay.chargedOnce}</div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}
