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
import { combine, format, request, runChain, type ChainOptions, type Combinator, type Hop, type Req } from "./promise";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const valueOf = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;

/* ---------- 01 Pending, fulfilled, rejected ---------- */
{
  const root = byId("flow-promise");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  type State = "pending" | "fulfilled" | "rejected";
  const light = (tag: string | null) => {
    lightCode("then", tag);
    lightCode("await", tag);
  };
  const dimServer = (on: boolean) => flow.node("server").toggleAttribute("data-dim", on);
  const HANDLERS = [".then(res => res.json())", ".then(user => show(user))", ".catch(err => showError(err))"];

  // The promise as the engine keeps it: a state, a value once settled, and the callbacks waiting on it.
  const box = (name: string, state: State, value: string | null, handlers: string[]) =>
    `${label(name)}<div class="compare" style="margin-top:0">
      <div><span class="lab">${F.state}</span><span class="val"><span class="pr-pill ${state}">${state}</span></span></div>
      <div><span class="lab">${F.value}</span><span class="val">${value === null ? `<span class="pr-muted">${F.noValue}</span>` : esc(value)}</span></div>
      <div><span class="lab">${F.handlers}</span><span class="val">${handlers.length ? handlers.map((h) => `<span class="pr-handler">${esc(h)}</span>`).join("") : `<span class="pr-muted">${F.none}</span>`}</span></div>
    </div>`;
  const RESPONSE = "Response { status: 200 }";
  const FAILED = "TypeError: Failed to fetch";

  const steps: Step[] = [
    {
      caption: F.callFetch,
      button: F.attach,
      enter() {
        light("call");
        dimServer(false);
        flow.active("promise");
        panel.innerHTML = box("const p", "pending", null, []);
      },
    },
    {
      pending: F.storing,
      caption: F.stored,
      button: F.letAnswer,
      async enter(ctx) {
        light("then");
        dimServer(false);
        flow.active("code");
        panel.innerHTML = box("const p", "pending", null, []);
        await flow.move(ctx, "code", "promise", ".then(fn)", "token");
        flow.active("promise");
        panel.innerHTML = box("const p", "pending", null, HANDLERS);
      },
    },
    {
      pending: F.answering,
      caption: F.fulfilled,
      button: F.runHandlers,
      async enter(ctx) {
        light("then");
        dimServer(false);
        flow.active("promise");
        panel.innerHTML = box("const p", "pending", null, HANDLERS);
        await flow.move(ctx, "promise", "server", "GET /api/user");
        flow.active("server");
        await flow.move(ctx, "server", "promise", "200 OK", "ok");
        flow.active("promise");
        panel.innerHTML = box("const p", "fulfilled", RESPONSE, HANDLERS) + row(true, "lock", F.settleOnce);
      },
    },
    {
      pending: F.running,
      caption: F.handlersRan,
      button: F.tryFail,
      async enter(ctx) {
        light("ok");
        dimServer(true);
        flow.active("promise");
        panel.innerHTML = box("const p", "fulfilled", RESPONSE, HANDLERS);
        await flow.move(ctx, "promise", "code", "show(user)", "ok");
        flow.active("code");
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.thenRan) + row(true, "arrow", F.catchSkipped));
      },
    },
    {
      pending: F.failing,
      caption: F.rejected,
      button: F.rewrite,
      async enter(ctx) {
        light("fail");
        dimServer(false);
        flow.active("promise");
        panel.innerHTML = box("const p2", "pending", null, HANDLERS);
        await flow.move(ctx, "promise", "server", "GET /api/user");
        flow.active("server");
        await flow.move(ctx, "server", "promise", "offline", "bad");
        flow.active("promise");
        panel.innerHTML = box("const p2", "rejected", FAILED, HANDLERS);
        await flow.move(ctx, "promise", "code", "showError(err)", "bad");
        flow.active("code");
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.thenSkipped) + row(true, "check", F.catchRan));
      },
    },
    {
      pending: F.awaiting,
      caption: F.awaitSugar,
      button: F.startOver,
      async enter(ctx) {
        light("await");
        dimServer(true);
        flow.active("code");
        panel.innerHTML = `${label("await")}<pre class="pr-wire">const res = await fetch(url);\nshow(res);</pre>
          <div class="pr-same">${F.awaitIs}</div>
          <pre class="pr-wire">fetch(url).then((res) => {\n  show(res);\n});</pre>`;
        await flow.move(ctx, "code", "promise", "await", "token");
        flow.active("promise");
        await flow.move(ctx, "promise", "code", "res", "ok");
        flow.active("code");
        lightCode("await", ["await", "awaitfail"]);
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.awaitThrows));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Build a chain ---------- */
{
  const C = T.chain;
  const hopsEl = byId("ch-hops");
  const status = byId("ch-status");
  const opts: ChainOptions = { start: "resolve", a: "return", b: "return" };
  let seq = 0;

  const hop = (name: string, h: Hop, i: number) => {
    const io = !h.ran
      ? `<span class="pr-muted">${C.skipped}</span>`
      : `${C.got} <b>${esc(h.input)}</b>, ${h.threw ? `<span class="bad">${C.threw} Error</span>` : h.output ? `${C.gave} <b>${esc(h.output)}</b>` : C.ran}`;
    return `<li class="pr-hop${h.ran ? "" : " skip"}" style="--d:${i * 80}ms"><span class="pr-hop-name">${name}</span><span class="pr-hop-io">${io}</span></li>`;
  };

  async function paint() {
    const id = ++seq;
    const r = await runChain(opts);
    if (id !== seq) return;
    const startText = r.start.ok ? "Promise.resolve(1)" : 'Promise.reject(new Error("start"))';
    const fin: Hop = { ran: r.finally, input: "", output: "", threw: false };
    hopsEl.innerHTML = [
      `<li class="pr-hop"><span class="pr-hop-name">start</span><span class="pr-hop-io">${esc(startText)}</span></li>`,
      hop(".then(A)", r.a, 1),
      hop(".catch()", r.catch, 2),
      hop(".then(B)", r.b, 3),
      `<li class="pr-hop"><span class="pr-hop-name">.finally()</span><span class="pr-hop-io">${fin.ran ? C.ran : C.skipped}</span></li>`,
    ].join("");

    const why = !r.end.ok ? C.noCatchAfter : r.catch.ran ? C.recovered : C.clean;
    status.className = `status ${r.end.ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(r.end.ok ? "check" : "x")}<span>${esc(r.end.ok ? C.fulfilled(r.end.value) : C.rejected(r.end.value))}. ${why}</span>`;

    const tags = [r.start.ok ? "res" : "rej"];
    if (r.a.ran) tags.push("a", r.a.threw ? "athrow" : "aret");
    if (r.catch.ran) tags.push("catch");
    if (r.b.ran) tags.push("b", r.b.threw ? "bthrow" : "bret");
    tags.push("finally");
    lightCode("chain", tags);
  }

  const bind = (id: string, key: keyof ChainOptions) =>
    byId(id).addEventListener("valuechange", (e) => {
      const v = valueOf(e);
      if (!v) return;
      (opts as Record<keyof ChainOptions, string>)[key] = v;
      paint();
    });
  bind("ch-start", "start");
  bind("ch-a", "a");
  bind("ch-b", "b");
  paint();
}

/* ---------- 03 all, race, allSettled, any ---------- */
{
  const B = T.comb;
  const MAX = 2000;
  const kindEl = byId("cb-kind");
  const runWrap = byId("cb-run");
  const outEl = byId("cb-out");
  const whenEl = byId("cb-when");
  const status = byId("cb-status");
  const rows = [...document.querySelectorAll<HTMLElement>("#combine [data-req]")];
  let kind: Combinator = "all";
  let running = false;

  const reqs: Req[] = rows.map((el) => ({
    name: el.dataset.req!,
    ms: Number(el.querySelector("[data-ms]")!.getAttribute("default-value")),
    ok: el.querySelector("[data-ok]")!.getAttribute("default-value") === "ok",
  }));
  const parts = (el: HTMLElement) => ({
    bar: el.querySelector<HTMLElement>(".pr-bar")!,
    end: el.querySelector<HTMLElement>(".pr-end")!,
    cut: el.querySelector<HTMLElement>(".pr-cut")!,
    state: el.querySelector<HTMLElement>("[data-state]")!,
  });

  function reset() {
    rows.forEach((el) => {
      const p = parts(el);
      p.bar.style.transition = "none";
      p.bar.style.transform = "scaleX(0)";
      p.end.className = "pr-end";
      p.end.innerHTML = "";
      p.cut.classList.remove("on");
      p.state.className = "pr-req-state";
      p.state.textContent = "";
    });
    outEl.innerHTML = "";
    whenEl.textContent = "";
    whenEl.className = "";
    status.className = "status";
    status.textContent = B.idle;
  }

  function why(ok: boolean) {
    if (kind === "all") return ok ? B.why.allOk : B.why.allFail;
    if (kind === "any") return ok ? B.why.anyOk : B.why.anyFail;
    return kind === "race" ? B.why.race : B.why.allSettled;
  }

  async function start() {
    if (running) return;
    running = true;
    runWrap.toggleAttribute("disabled", true);
    reset();
    status.textContent = B.runningNow;
    outEl.innerHTML = `<span class="pr-muted">${B.pending}</span>`;
    // let the reset land before the bars start growing
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const t0 = performance.now();
    const ps = reqs.map((r, k) => {
      const p = parts(rows[k]);
      p.bar.style.transition = `transform ${r.ms}ms linear`;
      p.bar.style.transform = `scaleX(${r.ms / MAX})`;
      p.state.textContent = B.pending;
      const promise = request(r);
      // mark each request where it really settled
      const mark = (ok: boolean) => {
        const at = Math.round(performance.now() - t0);
        p.end.style.left = `${(r.ms / MAX) * 100}%`;
        p.end.className = `pr-end on ${ok ? "ok" : "bad"}`;
        p.end.innerHTML = svg(ok ? "check" : "x");
        p.state.className = `pr-req-state ${ok ? "ok" : "bad"}`;
        p.state.textContent = B.settledAt(at);
      };
      promise.then(() => mark(true), () => mark(false));
      return promise;
    });

    const res = await combine(kind, ps, t0);
    const at = Math.round(res.at);
    rows.forEach((el) => {
      const cut = parts(el).cut;
      cut.style.left = `${Math.min(100, (res.at / MAX) * 100)}%`;
      cut.classList.add("on");
    });
    whenEl.textContent = res.ok ? B.fulfilledAt(at) : B.rejectedAt(at);
    whenEl.className = res.ok ? "ok" : "bad";
    outEl.innerHTML = format(res.value).map((l) => esc(l)).join("\n");
    flash(outEl);
    status.className = `status ${res.ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(res.ok ? "check" : "x")}<span>${why(res.ok)}</span>`;

    // the other requests keep running: a combinator never cancels them
    await Promise.allSettled(ps);
    running = false;
    runWrap.toggleAttribute("disabled", false);
  }

  rows.forEach((el, k) => {
    const out = el.querySelector<HTMLElement>("[data-ms-out]")!;
    el.querySelector("[data-ms]")!.addEventListener("valuechange", (e) => {
      reqs[k].ms = Number((e as CustomEvent<{ value: number }>).detail.value);
      out.textContent = `${reqs[k].ms} ms`;
      if (!running) reset();
    });
    el.querySelector("[data-ok]")!.addEventListener("valuechange", (e) => {
      const v = valueOf(e);
      if (!v) return;
      reqs[k].ok = v === "ok";
      if (!running) reset();
    });
  });
  kindEl.addEventListener("valuechange", (e) => {
    const v = valueOf(e) as Combinator | null;
    if (!v) return;
    kind = v;
    lightCode("combine", kind);
    if (!running) reset();
  });
  runWrap.addEventListener("action", start);
  lightCode("combine", kind);
  reset();
}
