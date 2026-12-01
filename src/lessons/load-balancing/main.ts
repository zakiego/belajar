import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow, type Flow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";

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
  const light = (tag: string | string[] | null) => lightCode("proxy", tag);
  const request = "GET / HTTP/1.1\nHost: shop.test";
  const forwarded = `GET / HTTP/1.1\nHost: shop.test\nX-Forwarded-For: ${YOUR_IP}`;
  const response = "HTTP/1.1 200 OK\nContent-Type: text/html\nX-Served-By: app-2";

  const pickList = (last: number, next: number) =>
    `<div class="pick">${SERVERS.map(
      (s, i) => `<div class="pick-row${i === next ? " on" : ""}"><span class="pool-name">${s.name}</span><span class="mono">${s.host}</span><span class="pick-tag">${i === next ? "next" : i === last ? "took the last one" : ""}</span></div>`,
    ).join("")}</div>`;

  const steps: Step[] = [
    {
      caption: "You open shop.test. Its address is the load balancer, not a server",
      button: "Send the request",
      enter() {
        light(null);
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Request", ` <b>https://shop.test/</b>`)}${pre(request)}
          <div class="compare">
            <div><span class="lab">shop.test</span><span class="val">${LB_IP}, the load balancer</span></div>
            <div><span class="lab">app-1 to 3</span><span class="val lb-muted">10.0.0.11 to .13, private</span></div>
          </div>`;
      },
    },
    {
      pending: "Sending…",
      caption: "The load balancer gets it. It's the only public address",
      button: "Pick a server",
      async enter(ctx) {
        light("listen");
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Request", ` <b>to ${LB_IP}:443</b>`)}${pre(request)}`;
        await flow.move(ctx, "you", "lb", "GET /");
        flow.active("lb");
      },
    },
    {
      caption: "Round robin: app-1 took the last request, so app-2 is next",
      button: "Forward it",
      enter() {
        light("pick");
        flow.active("lb");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Server pool", ` <b>round robin</b>`)}${pickList(0, 1)}`;
      },
    },
    {
      pending: "Forwarding…",
      caption: "It passes your request on and adds who sent it",
      button: "Send the response",
      async enter(ctx) {
        light("forward");
        flow.active("lb");
        setServer(flow, "app-2");
        panel.innerHTML = `${label("Forwarded to", ` <b>${SERVERS[1].host}:8080</b>`)}${pre(forwarded, `X-Forwarded-For: ${YOUR_IP}`)}`;
        await flow.move(ctx, "lb", "servers", "GET /");
        flow.active("servers");
      },
    },
    {
      pending: "Answering…",
      caption: "The reply comes back the same way. You never see app-2's address",
      button: "Send another",
      async enter(ctx) {
        light("respond");
        flow.active("servers");
        setServer(flow, "app-2");
        panel.innerHTML = `${label("Response")}${pre(response, "X-Served-By: app-2")}`;
        await flow.move(ctx, "servers", "lb", "200 OK", "ok");
        flow.active("lb");
        await flow.move(ctx, "lb", "you", "200 OK", "ok");
        flow.active("you");
      },
    },
    {
      pending: "Sending…",
      caption: "The next request goes to app-3. Taking turns spreads the work",
      button: "Start over",
      async enter(ctx) {
        light(["listen", "pick", "forward"]);
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Server pool", ` <b>round robin</b>`)}${pickList(1, 2)}`;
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
  const HINT: Record<Algo, string> = {
    rr: "Takes turns and never looks at how busy a server is",
    lc: "Sends each request to the server with the fewest open ones",
    hash: "Keeps each visitor on one server, even when that's uneven",
  };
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
    open.textContent = `${s.open} open`;
    total.textContent = `${s.total} served`;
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
    status.innerHTML = `${slow ? "GET /export" : "GET /"} <span class="lb-muted">from ${ip}</span> → <b>${SERVERS[i].name}</b>`;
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
  status.textContent = "Send requests and watch where they land";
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
    s.badge.textContent = s.inPool ? "in pool" : "removed";
  }

  pool.querySelectorAll<HTMLElement>("ui-switch").forEach((sw) => {
    const i = Number(sw.dataset.index);
    sw.addEventListener("checkedchange", (e) => {
      const s = servers[i];
      s.up = !!(e as CustomEvent<{ value: boolean }>).detail.value;
      paintRow(i);
      if (!s.up && s.inPool) setStatus("bad", `${svg("warning")}${s.name} stopped. The load balancer doesn't know yet`);
      else if (s.up && !s.inPool) setStatus("", `${s.name} is back. It rejoins after a health check`);
      else setStatus("", `${s.name} is ${s.up ? "running" : "down"}`);
      light(null);
    });
  });

  sendWrap.addEventListener("action", () => {
    const results: { name: string; code: number }[] = [];
    for (let k = 0; k < 6; k++) {
      const live = servers.filter((s) => s.inPool);
      if (!live.length) {
        results.push({ name: "no server", code: 503 });
        continue;
      }
      const s = live[turn++ % live.length];
      results.push({ name: s.name, code: s.up ? 200 : 502 });
    }
    logLabel.textContent = "Last 6 requests";
    log.innerHTML = results.map((r, k) => chip(r.code === 200, `${r.name} ${r.code}`, k)).join("");
    const failed = results.filter((r) => r.code !== 200);
    if (!failed.length) {
      setStatus("ok", `${svg("check")}All 6 answered 200`);
      light(["pool"]);
    } else if (failed[0].code === 503) {
      setStatus("bad", `${svg("x")}The pool is empty, so every request gets 503`);
      light(["pool", "none"]);
    } else {
      const names = [...new Set(failed.map((r) => r.name))].join(", ");
      setStatus("bad", `${svg("x")}${failed.length} failed: ${names} is down but still in the pool`);
      light(["pool", "fail"]);
    }
  });

  checkWrap.addEventListener("action", () => {
    const changes: string[] = [];
    servers.forEach((s, i) => {
      if (s.inPool !== s.up) changes.push(`${s.name} ${s.up ? "back in" : "removed from"} the pool`);
      s.inPool = s.up;
      paintRow(i);
    });
    logLabel.textContent = "Health check";
    log.innerHTML = servers.map((s, k) => chip(s.up, `${s.name} /health ${s.up ? "200" : "timeout"}`, k)).join("");
    if (changes.length) setStatus("ok", `${svg("check")}${changes.join(", ")}`);
    else setStatus("", "Nothing changed");
    light(["check", "mark"]);
  });

  log.innerHTML = `<span class="chips-empty">None yet</span>`;
  setStatus("", "Turn a server off, then send requests");
  servers.forEach((_, i) => paintRow(i));
}

/* ---------- 04 Sessions: memory, sticky, shared store ---------- */
{
  const root = byId("flow-sessions");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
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
    `${label("Server memory")}<div class="mems">${box("app-1", a, cls.a)}${box("app-2", b, cls.b)}</div>`;
  const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${text}</div>`;
  const input = () => panel.querySelector("input");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Write something to put in your cart",
      button: "Add to cart",
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Cart", ` <b>POST /cart</b>`)}
          <ui-field class="field"><ui-field-label>Item</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.item)}" placeholder="Any item, like socks" maxlength="24" autocomplete="off" spellcheck="false" pattern=".*\\S.*" required /></ui-input></ui-field>`;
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
      pending: "Adding…",
      caption: "app-1 saves your cart in its own memory",
      button: "Open the cart again",
      async enter(ctx) {
        light("add");
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Request", ` <b>POST /cart</b>`)}<pre class="json">${jsonHtml({ item: state.item })}</pre>`;
        await flow.move(ctx, "you", "lb", `+ ${short(state.item, 10)}`, "token");
        flow.active("lb");
        setServer(flow, "app-1");
        await flow.move(ctx, "lb", "servers", "to app-1", "token");
        flow.active("servers");
        panel.innerHTML = memories(cart(), {}, { a: "on" });
      },
    },
    {
      pending: "Loading…",
      caption: "Round robin sent you to app-2. It has never seen you",
      button: "Try sticky sessions",
      async enter(ctx) {
        light("miss");
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Request", ` <b>GET /cart</b>`)}${pre(`Cookie: sid=${SID}`)}`;
        await flow.move(ctx, "you", "lb", "GET /cart");
        flow.active("lb");
        setServer(flow, "app-2");
        await flow.move(ctx, "lb", "servers", "to app-2");
        flow.active("servers");
        panel.innerHTML = memories(cart(), {}, { b: "bad" }) + row(false, "app-2 answers []. Your cart looks empty");
      },
    },
    {
      pending: "Loading…",
      caption: "A cookie pins you to app-1, so your cart is back",
      button: "Now app-1 restarts",
      async enter(ctx) {
        light("sticky");
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Request", ` <b>GET /cart</b>`)}${pre(`Cookie: sid=${SID}; lb=app-1`, "lb=app-1")}`;
        await flow.move(ctx, "you", "lb", "lb=app-1", "token");
        flow.active("lb");
        setServer(flow, "app-1");
        await flow.move(ctx, "lb", "servers", "to app-1", "token");
        flow.active("servers");
        panel.innerHTML = memories(cart(), {}, { a: "on" }) + row(true, `app-1 answers ${answer()}`);
      },
    },
    {
      caption: "A deploy restarts app-1. Its memory is wiped, and your cart with it",
      button: "Use a shared store",
      enter() {
        light("crash");
        flow.active("servers");
        setServer(flow, "app-1");
        panel.innerHTML = memories({}, {}, { a: "bad" }) + row(false, "Sticky sessions can't help. The cart only lived on app-1");
      },
    },
    {
      pending: "Adding…",
      caption: "Now servers keep sessions in Redis, outside themselves",
      button: "Open the cart again",
      async enter(ctx) {
        light("set");
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Request", ` <b>POST /cart</b>`)}<pre class="json">${jsonHtml({ item: state.item })}</pre>`;
        await flow.move(ctx, "you", "lb", `+ ${short(state.item, 10)}`, "token");
        flow.active("lb");
        setServer(flow, "app-1");
        await flow.move(ctx, "lb", "servers", "to app-1", "token");
        flow.active("servers");
        await flow.move(ctx, "servers", "store", "SET cart", "token");
        flow.active("store");
        panel.innerHTML = `${label("Redis")}<pre class="json reveal">${jsonHtml({ [`cart:${SID}`]: [state.item] })}</pre>`;
      },
    },
    {
      pending: "Loading…",
      caption: "app-2 reads the same store, so your cart is there",
      button: "Start over",
      async enter(ctx) {
        light("get");
        flow.active("you");
        setServer(flow, "Servers");
        panel.innerHTML = `${label("Request", ` <b>GET /cart</b>`)}${pre(`Cookie: sid=${SID}`)}`;
        await flow.move(ctx, "you", "lb", "GET /cart");
        flow.active("lb");
        setServer(flow, "app-2");
        await flow.move(ctx, "lb", "servers", "to app-2");
        flow.active("servers");
        await flow.move(ctx, "servers", "store", "GET cart");
        flow.active(["servers", "store"]);
        panel.innerHTML = `${label("Redis")}<pre class="json">${jsonHtml({ [`cart:${SID}`]: [state.item] })}</pre>${row(true, `app-2 answers ${answer()}. Any server can take you now`)}`;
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
