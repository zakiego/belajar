import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label, reducedMotion, short } from "../../kit/util";
import { GUID, HOST, acceptFor, byteLength, hex, randomKey, textFrame, upgradeRequest, upgradeResponse } from "./ws";

const OPS = {
  sha1: (dur = 1200): PipeNode => ({ op: "SHA-1", icon: "hash", dur, color: "var(--amber)" }),
};
const byId = (id: string) => document.getElementById(id)!;

// Headers worth seeing in a request or response get a highlight.
const wireHtml = (text: string) =>
  text
    .split("\n")
    .map((line) => (/^(Upgrade|Connection|Sec-WebSocket-(Key|Accept)|HTTP\/1\.1 101)/.test(line) ? `<span class="hl">${esc(line)}</span>` : esc(line)))
    .join("\n");

/* ---------- 01 The upgrade handshake ---------- */
{
  const root = byId("flow-upgrade");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { key: "", accept: "" };
  const light = (tag: string | null) => {
    lightCode("client", tag);
    lightCode("server", tag);
  };
  const frameRow = (dir: string, text: string, bytes: number, d = 0) =>
    `<div class="reveal" style="--d:${d}ms"><span class="lab">${dir}</span><span class="val">${esc(text)} <span class="ws-dim">· ${bytes} bytes</span></span></div>`;

  const steps: Step[] = [
    {
      caption: "A WebSocket starts as a plain HTTP request",
      button: "Send the request",
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label("Goal")}<p style="margin:0">Turn one HTTP request into a line that stays open, so either side can talk at any time</p>`;
      },
    },
    {
      pending: "Sending…",
      caption: "It asks to switch to WebSocket and sends a random key",
      button: "Work out the answer",
      async enter(ctx) {
        light("request");
        flow.active("browser");
        state.key = randomKey();
        panel.innerHTML = `${label("Request", ` <b>GET /room</b>`)}<pre class="ws-wire">${wireHtml(upgradeRequest(state.key))}</pre>`;
        await flow.move(ctx, "browser", "server", "GET + Upgrade");
        flow.active("server");
      },
    },
    {
      pending: "Hashing…",
      caption: "The server adds a fixed GUID to the key and hashes it",
      button: "Switch protocols",
      async enter(ctx) {
        light("accept");
        flow.active("server");
        state.accept = await ctx.run(acceptFor(state.key));
        const p = pipe([{ k: "key + GUID", v: `${state.key}${GUID}` }, OPS.sha1(), { k: "base64", v: state.accept, cls: "accept" }]);
        panel.innerHTML = `${label("Sec-WebSocket-Accept")}${p.html}
          <div class="compare reveal" style="--d:${p.end}ms">
            <div><span class="lab">key</span><span class="val">${esc(state.key)}</span></div>
            <div><span class="lab">GUID</span><span class="val ws-dim">${GUID}</span></div>
            <div><span class="lab">accept</span><span class="val ws-accept">${esc(state.accept)}</span></div>
          </div>`;
        await ctx.wait(p.end + 600);
      },
    },
    {
      pending: "Answering…",
      caption: "101 Switching Protocols. From here on it's not HTTP",
      button: "Check the answer",
      async enter(ctx) {
        light("switch");
        flow.active("server");
        panel.innerHTML = `${label("Response")}<pre class="ws-wire">${wireHtml(upgradeResponse(state.accept))}</pre>`;
        await flow.move(ctx, "server", "browser", "101 Switching", "token");
        flow.active("browser");
      },
    },
    {
      pending: "Checking…",
      caption: "The browser runs the same hash. A match proves the server speaks WebSocket",
      button: "Say hello",
      async enter(ctx) {
        light("check");
        flow.active("browser");
        const expected = await ctx.run(acceptFor(state.key));
        const p = pipe([{ k: "my key + GUID", v: `${state.key}${GUID}` }, OPS.sha1(1000), { k: "expected", v: expected, cls: "accept" }]);
        panel.innerHTML = `${label("Browser")}${p.html}
          <div class="compare reveal" style="--d:${p.end}ms">
            <div><span class="lab">got</span><span class="val ws-accept">${esc(state.accept)}</span></div>
            <div><span class="lab">expected</span><span class="val ws-accept">${esc(expected)}</span></div>
          </div>`;
        await ctx.wait(p.end + 600);
        const ok = expected === state.accept;
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${ok ? "Match, the connection is open" : "No match, the browser closes it"}</div>`);
      },
    },
    {
      pending: "Sending frames…",
      caption: "The line stays open. Either side can send at any time",
      button: "Start over",
      async enter(ctx) {
        light("open");
        flow.active(["browser", "server"]);
        const hello = textFrame("hello", true);
        const back = textFrame("hi Ana", false);
        panel.innerHTML = `${label("Frames on the same connection", `<a href="#frame">Inside a frame ↓</a>`)}<div class="compare ws-log" style="margin-top:0"></div>`;
        const log = panel.querySelector<HTMLElement>(".ws-log")!;
        await flow.move(ctx, "browser", "server", "hello");
        log.insertAdjacentHTML("beforeend", frameRow("to server", "hello", hello.bytes.length));
        await flow.move(ctx, "server", "browser", "hi Ana", "token");
        log.insertAdjacentHTML("beforeend", frameRow("to browser", "hi Ana", back.bytes.length));
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}No new request, no headers. Just small frames</div>`);
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Chat ---------- */
{
  const stage = byId("chat-stage");
  const flow = makeFlow(stage);
  const fromPicker = byId("chat-from");
  const input = byId("chat-input") as HTMLInputElement;
  const sendWrap = byId("chat-send");
  const pushWrap = byId("chat-push");
  const status = byId("chat-status");
  const screens = { ana: byId("screen-ana"), ben: byId("screen-ben") };
  const NAMES = { ana: "Ana", ben: "Ben" } as const;
  const SCORES = ["Goal! 1-0", "Goal! 1-1", "Goal! 2-1", "Goal! 2-2", "Goal! 3-2"];
  type Who = keyof typeof NAMES;
  let from: Who = "ana";
  let pushes = 0;
  let frames = 0;
  let bytes = 0;

  // Packets here are not part of a step, so nothing needs to cancel them.
  const free: Ctx = {
    check() {},
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, reducedMotion() ? Math.min(ms, 60) : ms)),
    run: (promise) => promise,
    async animate(el, frames, opts) {
      const a = el.animate(frames, reducedMotion() ? { ...opts, duration: 1 } : opts);
      await a.finished.catch(() => {});
    },
  };

  const addLine = (who: Who, author: string, text: string, kind = "") => {
    const list = screens[who];
    list.insertAdjacentHTML("beforeend", `<li class="reveal ${kind}"><b>${esc(author)}</b> ${esc(text)}</li>`);
    while (list.children.length > 4) list.firstElementChild!.remove();
  };
  const count = (n: number) => {
    frames += 1;
    bytes += n;
    paintStatus();
  };
  const paintStatus = () => {
    if (!frames) {
      status.className = "status";
      status.textContent = "Send a message, or let the server push one";
      return;
    }
    status.className = "status ok";
    status.innerHTML = `${svg("check")}${frames} frames, ${bytes} bytes, 0 new requests`;
    flash(status);
  };
  const syncSend = () => sendWrap.toggleAttribute("disabled", !input.value.trim());

  async function send() {
    const text = input.value.trim();
    if (!text) return;
    const who = from;
    const other: Who = who === "ana" ? "ben" : "ana";
    input.value = "";
    syncSend();
    addLine(who, "You", text, "mine");
    lightCode("chat-client", "send");
    lightCode("chat-server", null);
    const up = textFrame(text, true);
    await flow.move(free, who, "server", short(text, 14));
    count(up.bytes.length);
    lightCode("chat-server", "relay");
    const down = textFrame(text, false);
    await flow.move(free, "server", other, short(text, 14), "token");
    count(down.bytes.length);
    lightCode("chat-client", "receive");
    addLine(other, NAMES[who], text);
  }

  async function push() {
    const text = SCORES[pushes++ % SCORES.length];
    lightCode("chat-server", "push");
    lightCode("chat-client", null);
    const f = textFrame(text, false);
    await Promise.all(
      (["ana", "ben"] as const).map(async (who) => {
        await flow.move(free, "server", who, text, "ok");
        count(f.bytes.length);
        addLine(who, "Server", text, "push");
      }),
    );
    lightCode("chat-client", "receive");
  }

  fromPicker.addEventListener("valuechange", (e) => {
    from = ((e as CustomEvent<{ value: string | null }>).detail.value ?? from) as Who;
  });
  input.addEventListener("input", syncSend);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    send();
  });
  sendWrap.addEventListener("action", send);
  pushWrap.addEventListener("action", push);
  syncSend();
  paintStatus();
}

/* ---------- 03 Inside a frame ---------- */
{
  const input = byId("frame-input") as HTMLInputElement;
  const fromPicker = byId("frame-from");
  const bytesEl = byId("frame-bytes");
  const parts = byId("frame-parts");
  const status = byId("frame-status");
  let fromBrowser = true;

  const group = (b: Uint8Array, cls: string) => (b.length ? `<span class="${cls}">${hex(b)}</span>` : "");

  function paint() {
    const text = input.value;
    if (!text) {
      bytesEl.innerHTML = `<span class="ws-dim">Write a message to build a frame</span>`;
      parts.innerHTML = "";
      status.className = "status";
      status.textContent = "";
      lightCode("frame", null);
      return;
    }
    const f = textFrame(text, fromBrowser);
    const n = f.text.length;
    bytesEl.innerHTML = [group(f.head, "h"), f.mask ? group(f.mask, "m") : "", group(f.payload, "p")].filter(Boolean).join(" ");
    const row = (lab: string, val: string, cls = "") => `<div><span class="lab">${lab}</span><span class="val ${cls}">${val}</span></div>`;
    parts.innerHTML =
      row("FIN", "1, this is the whole message") +
      row("opcode", "1, text") +
      row("MASK", fromBrowser ? "1, masked" : "0, not masked") +
      row("length", `${n} bytes${n >= 126 ? ", in 2 extra bytes" : ""}`) +
      (f.mask ? row("mask key", hex(f.mask), "ws-m") : "") +
      row("text", hex(f.text), "ws-p") +
      (f.mask ? row("masked", hex(f.payload), "ws-p") : "");
    status.className = "status ok";
    status.innerHTML = `${svg("check")}${f.bytes.length} bytes on the wire, ${f.bytes.length - n} of them header`;
    flash(bytesEl);
    lightCode("frame", fromBrowser ? ["payload", "fin", "len", "mask", "client"] : ["payload", "fin", "len", "server"]);
  }

  input.addEventListener("input", paint);
  fromPicker.addEventListener("valuechange", (e) => {
    fromBrowser = ((e as CustomEvent<{ value: string | null }>).detail.value ?? "browser") === "browser";
    paint();
  });
  paint();
}

/* ---------- 04 Polling vs long polling vs WebSocket ---------- */
{
  const picker = byId("cmp-method");
  const slider = byId("rate-slider");
  const rateNow = byId("rate-now");
  const lanes = byId("lanes");
  const MINUTE = 60;
  const POLL_EVERY = 5;
  const LONG_TIMEOUT = 30;

  // Realistic headers, measured byte for byte. Every HTTP round trip pays all of them.
  const reqHeaders = (path: string) =>
    `GET ${path} HTTP/1.1\r\nHost: ${HOST}\r\nUser-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36\r\nAccept: application/json\r\nAccept-Encoding: gzip, br\r\nAccept-Language: en-US,en;q=0.9\r\nCookie: session=8f2c41d0a97e4b1c\r\n\r\n`;
  const resHeaders = `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nDate: Wed, 02 Dec 2026 09:00:00 GMT\r\nContent-Length: 64\r\n\r\n`;
  const POLL_BYTES = byteLength(reqHeaders("/messages?since=1042")) + byteLength(resHeaders);
  const LONG_BYTES = byteLength(reqHeaders("/messages/wait")) + byteLength(resHeaders);
  const WS_HANDSHAKE = byteLength(upgradeRequest("dGhlIHNhbXBsZSBub25jZQ==") + "\n\n") + byteLength(upgradeResponse("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=") + "\n\n");
  const WS_FRAME_HEAD = 2;

  type Span = [number, number];
  type Result = { requests: Span[]; bytes: number; delay: number };

  const messageTimes = (n: number) => Array.from({ length: n }, (_, i) => ((i + 0.5) * MINUTE) / n);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

  function polling(msgs: number[]): Result {
    const requests: Span[] = [];
    for (let t = 0; t < MINUTE; t += POLL_EVERY) requests.push([t, t + 0.3]);
    const delay = avg(msgs.map((m) => Math.ceil(m / POLL_EVERY) * POLL_EVERY - m));
    return { requests, bytes: requests.length * POLL_BYTES, delay };
  }

  function longPolling(msgs: number[]): Result {
    const requests: Span[] = [];
    let t = 0;
    let k = 0;
    while (t < MINUTE) {
      const next = msgs[k];
      if (next !== undefined && next - t <= LONG_TIMEOUT) {
        requests.push([t, next]);
        t = next;
        k++;
      } else {
        const end = Math.min(t + LONG_TIMEOUT, MINUTE);
        requests.push([t, end]);
        t = t + LONG_TIMEOUT;
      }
    }
    return { requests, bytes: requests.length * LONG_BYTES, delay: 0 };
  }

  const websocket = (msgs: number[]): Result => ({ requests: [[0, MINUTE]], bytes: WS_HANDSHAKE + msgs.length * WS_FRAME_HEAD, delay: 0 });

  const SIMS = { poll: polling, long: longPolling, ws: websocket };
  type Method = keyof typeof SIMS;
  let method: Method = "poll";
  let rate = 0;
  const last: Partial<Record<Method, string>> = {};

  const pct = (t: number) => `${((t / MINUTE) * 100).toFixed(2)}%`;
  const kb = (n: number) => (n < 1000 ? `${n} B` : `${(n / 1000).toFixed(1)} kB`);

  function paint() {
    const msgs = messageTimes(rate);
    rateNow.textContent = String(rate);
    lanes.querySelectorAll<HTMLElement>("[data-lane]").forEach((lane) => {
      const m = lane.dataset.lane as Method;
      const r = SIMS[m](msgs);
      lane.toggleAttribute("data-on", m === method);
      lane.querySelector("[data-track]")!.innerHTML =
        r.requests.map(([a, b]) => `<i class="req" style="left:${pct(a)};width:${pct(Math.max(b - a, 0.3))}"></i>`).join("") +
        msgs.map((t) => `<i class="msg" style="left:${pct(t)}"></i>`).join("");
      const stats = `<span><b>${r.requests.length}</b> ${r.requests.length === 1 ? "request" : "requests"}</span><span><b>${kb(r.bytes)}</b> of headers</span>${rate ? `<span><b>${r.delay.toFixed(1)} s</b> late on average</span>` : ""}`;
      const el = lane.querySelector<HTMLElement>("[data-stats]")!;
      if (last[m] !== stats) {
        el.innerHTML = stats;
        if (last[m] !== undefined) flash(el);
        last[m] = stats;
      }
    });
    lightCode("compare", method);
  }

  picker.addEventListener("valuechange", (e) => {
    method = ((e as CustomEvent<{ value: string | null }>).detail.value ?? method) as Method;
    paint();
  });
  slider.addEventListener("valuechange", (e) => {
    rate = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}
