import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow, type Flow } from "../../kit/flow";
import { pick as pickCopy } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { copy } from "./copy";

const T = pickCopy(copy);

const byId = (id: string) => document.getElementById(id)!;
const SERVERS = [
  { name: "app-1", host: "10.0.0.11" },
  { name: "app-2", host: "10.0.0.12" },
  { name: "app-3", host: "10.0.0.13" },
];
const LB_IP = "203.0.113.10";
const YOUR_IP = "198.51.100.7";

// The "Servers" node shows which server the load balancer picked.
const setServer = (flow: Flow, text: string) => {
  flow.node("servers").querySelector(".node-label")!.textContent = text;
};
// Plain text in a pre, with one part marked.
const pre = (text: string, mark?: string) => {
  const safe = esc(text);
  return `<pre class="json">${mark ? safe.replace(esc(mark), `<span class="hl">${esc(mark)}</span>`) : safe}</pre>`;
};

/* ---------- 01 One request through the load balancer ---------- */
{
  const root = byId("flow-route");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const R = T.route;
  const light = (tag: string | string[] | null) => lightCode("proxy", tag);
  const request = "GET / HTTP/1.1\nHost: shop.test";
  const forwarded = `GET / HTTP/1.1\nHost: shop.test\nX-Forwarded-For: ${YOUR_IP}`;
  const response = "HTTP/1.1 200 OK\nContent-Type: text/html\nX-Served-By: app-2";

  const pickList = (last: number, next: number) =>
    `<div class="pick">${SERVERS.map(
      (s, i) => `<div class="pick-row${i === next ? " on" : ""}"><span class="pool-name">${s.name}</span><span class="mono">${s.host}</span><span class="pick-tag">${i === next ? R.next : i === last ? R.tookLast : ""}</span></div>`,
    ).join("")}</div>`;

  const steps: Step[] = [
    {
      caption: R.open,
      button: R.sendRequest,
      enter() {
        light(null);
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(R.request, ` <b>https://shop.test/</b>`)}${pre(request)}
          <div class="compare">
            <div><span class="lab">shop.test</span><span class="val">${R.theLb(LB_IP)}</span></div>
            <div><span class="lab">${R.appRange}</span><span class="val lb-muted">${R.privateRange}</span></div>
          </div>`;
      },
    },
    {
      pending: R.sending,
      caption: R.lbGets,
      button: R.pickServer,
      async enter(ctx) {
        light("listen");
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(R.request, R.to(`${LB_IP}:443`))}${pre(request)}`;
        await flow.move(ctx, "you", "lb", "GET /");
        flow.active("lb");
      },
    },
    {
      caption: R.rrNext,
      button: R.forwardIt,
      enter() {
        light("pick");
        flow.active("lb");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(R.serverPool, R.roundRobin)}${pickList(0, 1)}`;
      },
    },
    {
      pending: R.forwarding,
      caption: R.passesOn,
      button: R.sendResponse,
      async enter(ctx) {
        light("forward");
        flow.active("lb");
        setServer(flow, "app-2");
        panel.innerHTML = `${label(R.forwardedTo, ` <b>${SERVERS[1].host}:8080</b>`)}${pre(forwarded, `X-Forwarded-For: ${YOUR_IP}`)}`;
        await flow.move(ctx, "lb", "servers", "GET /");
        flow.active("servers");
      },
    },
    {
      pending: R.answering,
      caption: R.replyBack,
      button: R.sendAnother,
      async enter(ctx) {
        light("respond");
        flow.active("servers");
        setServer(flow, "app-2");
        panel.innerHTML = `${label(R.response)}${pre(response, "X-Served-By: app-2")}`;
        await flow.move(ctx, "servers", "lb", "200 OK", "ok");
        flow.active("lb");
        await flow.move(ctx, "lb", "you", "200 OK", "ok");
        flow.active("you");
      },
    },
    {
      pending: R.sending,
      caption: R.nextGoes,
      button: R.startOver,
      async enter(ctx) {
        light(["listen", "pick", "forward"]);
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(R.serverPool, R.roundRobin)}${pickList(1, 2)}`;
        await flow.move(ctx, "you", "lb", "GET /");
        flow.active("lb");
        setServer(flow, "app-3");
        await flow.move(ctx, "lb", "servers", "GET /");
        flow.active("servers");
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Algorithms ---------- */
{
  type Algo = "rr" | "lc" | "hash";
  const picker = byId("algo-input");
  const pool = byId("algo-pool");
  const hint = byId("algo-hint");
  const status = byId("algo-status");
  const oneWrap = byId("algo-one");
  const manyWrap = byId("algo-many");
  const CLIENTS = ["198.51.100.7", "203.0.113.42", "192.0.2.15", "198.51.100.23"];
  const MAX_OPEN = 6;
  const FAST_MS = 3000;
  const SLOW_MS = 9000;
  const A = T.algo;
  const HINT: Record<Algo, string> = A.hints;
  const rows = SERVERS.map((s) => {
    const el = pool.querySelector<HTMLElement>(`[data-server="${s.name}"]`)!;
    return { el, fill: el.querySelector<HTMLElement>("[data-fill]")!, open: el.querySelector("[data-open]")!, total: el.querySelector("[data-total]")! };
  });
  const load = SERVERS.map(() => ({ open: 0, total: 0 }));
  let algo: Algo = "rr";
  let turn = 0;
  let sent = 0;

  const fnv1a = (s: string) => {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return h;
  };
  function pick(ip: string) {
    if (algo === "rr") return turn++ % SERVERS.length;
    if (algo === "lc") return load.reduce((best, s, i) => (s.open < load[best].open ? i : best), 0);
    return fnv1a(ip) % SERVERS.length;
  }
  function paintRow(i: number) {
    const { el, fill, open, total } = rows[i];
    const s = load[i];
    fill.style.transform = `scaleX(${Math.min(1, s.open / MAX_OPEN)})`;
    open.textContent = A.open(s.open);
    total.textContent = A.served(s.total);
    el.classList.toggle("hot", s.open >= 3);
    el.classList.toggle("full", s.open >= 5);
  }
  function send() {
    const n = sent++;
    const slow = n % 3 === 2;
    const ip = CLIENTS[n % CLIENTS.length];
    const i = pick(ip);
    load[i].open++;
    load[i].total++;
    paintRow(i);
    flash(rows[i].el);
    status.innerHTML = `${slow ? "GET /export" : "GET /"} <span class="lb-muted">${A.from(ip)}</span> → <b>${SERVERS[i].name}</b>`;
    setTimeout(
      () => {
        load[i].open--;
        paintRow(i);
      },
      slow ? SLOW_MS : FAST_MS,
    );
  }
  function setAlgo(next: Algo) {
    algo = next;
    turn = 0;
    load.forEach((s) => (s.total = 0));
    SERVERS.forEach((_, i) => paintRow(i));
    hint.textContent = HINT[algo];
    lightCode("algorithms", algo);
  }

  picker.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (v) setAlgo(v as Algo);
  });
  oneWrap.addEventListener("action", send);
  manyWrap.addEventListener("action", () => {
    for (let k = 0; k < 9; k++) setTimeout(send, k * 220);
  });
  status.textContent = A.start;
  setAlgo("rr");
}

/* ---------- 03 Health checks ---------- */
{
  const pool = byId("hc-pool");
  const log = byId("hc-log");
  const logLabel = byId("hc-log-label");
  const status = byId("hc-status");
  const sendWrap = byId("hc-send");
  const checkWrap = byId("hc-check");
  const servers = SERVERS.map((s) => {
    const row = pool.querySelector<HTMLElement>(`[data-server="${s.name}"]`)!;
    return { ...s, up: true, inPool: true, row, badge: row.querySelector<HTMLElement>("[data-badge]")! };
  });
  let turn = 0;
  const H = T.health;

  const light = (tags: string[] | null) => lightCode("health", tags);
  const setStatus = (kind: "ok" | "bad" | "", html: string) => {
    status.className = `status${kind ? " " + kind : ""}`;
    status.innerHTML = html;
  };
  const chip = (ok: boolean, text: string, k: number) => `<span class="chip ${ok ? "ok" : "bad"} reveal" style="--d:${k * 90}ms">${text}</span>`;

  function paintRow(i: number) {
    const s = servers[i];
    s.row.classList.toggle("down", !s.up);
    s.badge.classList.toggle("out", !s.inPool);
    s.badge.textContent = s.inPool ? H.inPool : H.removed;
  }

  pool.querySelectorAll<HTMLElement>("ui-switch").forEach((sw) => {
    const i = Number(sw.dataset.index);
    sw.addEventListener("checkedchange", (e) => {
      const s = servers[i];
      s.up = !!(e as CustomEvent<{ value: boolean }>).detail.value;
      paintRow(i);
      if (!s.up && s.inPool) setStatus("bad", `${svg("warning")}${H.stopped(s.name)}`);
      else if (s.up && !s.inPool) setStatus("", H.back(s.name));
      else setStatus("", s.up ? H.running(s.name) : H.down(s.name));
      light(null);
    });
  });

  sendWrap.addEventListener("action", () => {
    const results: { name: string; code: number }[] = [];
    for (let k = 0; k < 6; k++) {
      const live = servers.filter((s) => s.inPool);
      if (!live.length) {
        results.push({ name: H.noServer, code: 503 });
        continue;
      }
      const s = live[turn++ % live.length];
      results.push({ name: s.name, code: s.up ? 200 : 502 });
    }
    logLabel.textContent = H.last6;
    log.innerHTML = results.map((r, k) => chip(r.code === 200, `${r.name} ${r.code}`, k)).join("");
    const failed = results.filter((r) => r.code !== 200);
    if (!failed.length) {
      setStatus("ok", `${svg("check")}${H.all200}`);
      light(["pool"]);
    } else if (failed[0].code === 503) {
      setStatus("bad", `${svg("x")}${H.empty}`);
      light(["pool", "none"]);
    } else {
      const names = [...new Set(failed.map((r) => r.name))].join(", ");
      setStatus("bad", `${svg("x")}${H.failed(failed.length, names)}`);
      light(["pool", "fail"]);
    }
  });

  checkWrap.addEventListener("action", () => {
    const changes: string[] = [];
    servers.forEach((s, i) => {
      if (s.inPool !== s.up) changes.push(s.up ? H.backIn(s.name) : H.removedFrom(s.name));
      s.inPool = s.up;
      paintRow(i);
    });
    logLabel.textContent = H.healthCheck;
    log.innerHTML = servers.map((s, k) => chip(s.up, `${s.name} /health ${s.up ? "200" : H.timeout}`, k)).join("");
    if (changes.length) setStatus("ok", `${svg("check")}${changes.join(", ")}`);
    else setStatus("", H.nothing);
    light(["check", "mark"]);
  });

  log.innerHTML = `<span class="chips-empty">${H.noneYet}</span>`;
  setStatus("", H.start);
  servers.forEach((_, i) => paintRow(i));
}

/* ---------- 04 Sessions: memory, sticky, shared store ---------- */
{
  const root = byId("flow-sessions");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const S = T.sessions;
  const SID = "sid_9f2c";
  const state = { item: "" };
  const light = (tag: string | null) => {
    lightCode("memory", tag);
    lightCode("sticky", tag);
    lightCode("store", tag);
  };
  const cart = () => ({ [SID]: [state.item] });
  const answer = () => esc(short(JSON.stringify([state.item]), 24));
  const box = (name: string, content: unknown, cls = "") => `<div class="mem ${cls}"><div class="mem-name">${name}</div><pre class="json">${jsonHtml(content)}</pre></div>`;
  const memories = (a: unknown, b: unknown, cls: { a?: string; b?: string } = {}) =>
    `${label(S.serverMemory)}<div class="mems">${box("app-1", a, cls.a)}${box("app-2", b, cls.b)}</div>`;
  const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${text}</div>`;
  const input = () => panel.querySelector("input");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: S.write,
      button: S.addToCart,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(S.cart, ` <b>POST /cart</b>`)}
          <ui-field class="field"><ui-field-label>${S.item}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.item)}" placeholder="${S.itemPlaceholder}" maxlength="24" autocomplete="off" spellcheck="false" pattern=".*\\S.*" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.item = el.value.trim()));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: S.adding,
      caption: S.savesInMemory,
      button: S.openAgain,
      async enter(ctx) {
        light("add");
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(S.request, ` <b>POST /cart</b>`)}<pre class="json">${jsonHtml({ item: state.item })}</pre>`;
        await flow.move(ctx, "you", "lb", `+ ${short(state.item, 10)}`, "token");
        flow.active("lb");
        setServer(flow, "app-1");
        await flow.move(ctx, "lb", "servers", S.to("app-1"), "token");
        flow.active("servers");
        panel.innerHTML = memories(cart(), {}, { a: "on" });
      },
    },
    {
      pending: S.loading,
      caption: S.neverSeen,
      button: S.trySticky,
      async enter(ctx) {
        light("miss");
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(S.request, ` <b>GET /cart</b>`)}${pre(`Cookie: sid=${SID}`)}`;
        await flow.move(ctx, "you", "lb", "GET /cart");
        flow.active("lb");
        setServer(flow, "app-2");
        await flow.move(ctx, "lb", "servers", S.to("app-2"));
        flow.active("servers");
        panel.innerHTML = memories(cart(), {}, { b: "bad" }) + row(false, S.looksEmpty);
      },
    },
    {
      pending: S.loading,
      caption: S.pinned,
      button: S.restarts,
      async enter(ctx) {
        light("sticky");
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(S.request, ` <b>GET /cart</b>`)}${pre(`Cookie: sid=${SID}; lb=app-1`, "lb=app-1")}`;
        await flow.move(ctx, "you", "lb", "lb=app-1", "token");
        flow.active("lb");
        setServer(flow, "app-1");
        await flow.move(ctx, "lb", "servers", S.to("app-1"), "token");
        flow.active("servers");
        panel.innerHTML = memories(cart(), {}, { a: "on" }) + row(true, S.answers("app-1", answer()));
      },
    },
    {
      caption: S.wiped,
      button: S.useStore,
      enter() {
        light("crash");
        flow.active("servers");
        setServer(flow, "app-1");
        panel.innerHTML = memories({}, {}, { a: "bad" }) + row(false, S.stickyCantHelp);
      },
    },
    {
      pending: S.adding,
      caption: S.inRedis,
      button: S.openAgain,
      async enter(ctx) {
        light("set");
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(S.request, ` <b>POST /cart</b>`)}<pre class="json">${jsonHtml({ item: state.item })}</pre>`;
        await flow.move(ctx, "you", "lb", `+ ${short(state.item, 10)}`, "token");
        flow.active("lb");
        setServer(flow, "app-1");
        await flow.move(ctx, "lb", "servers", S.to("app-1"), "token");
        flow.active("servers");
        await flow.move(ctx, "servers", "store", "SET cart", "token");
        flow.active("store");
        panel.innerHTML = `${label("Redis")}<pre class="json reveal">${jsonHtml({ [`cart:${SID}`]: [state.item] })}</pre>`;
      },
    },
    {
      pending: S.loading,
      caption: S.sameStore,
      button: S.startOver,
      async enter(ctx) {
        light("get");
        flow.active("you");
        setServer(flow, T.route.servers);
        panel.innerHTML = `${label(S.request, ` <b>GET /cart</b>`)}${pre(`Cookie: sid=${SID}`)}`;
        await flow.move(ctx, "you", "lb", "GET /cart");
        flow.active("lb");
        setServer(flow, "app-2");
        await flow.move(ctx, "lb", "servers", S.to("app-2"));
        flow.active("servers");
        await flow.move(ctx, "servers", "store", "GET cart");
        flow.active(["servers", "store"]);
        panel.innerHTML = `${label("Redis")}<pre class="json">${jsonHtml({ [`cart:${SID}`]: [state.item] })}</pre>${row(true, S.anyServer(answer()))}`;
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      flow.node("store").toggleAttribute("data-dim", i < 5);
    },
  });
  r.go(0);
}
