import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { APEX, DOMAIN, clock, lookup, normalize, parts, type RecordType, type Rr } from "./zone";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${esc(text)}</div>`;

/* ---------- 01 One recursive lookup ---------- */
{
  const root = byId("flow-lookup");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const tldLabel = flow.node("tld").querySelector<HTMLElement>(".node-label")!;
  const state = { domain: "" };
  const L = T.lookup;
  const light = (tag: string | null) => {
    lightCode("stub", tag);
    lightCode("resolver", tag);
  };
  const input = () => panel.querySelector("input");
  const info = () => parts(state.domain);
  const q = () => `A ${short(state.domain, 14)}?`;

  // What the resolver has learned after n replies.
  const trail = (n: number) => {
    const p = info();
    const hops = [
      { who: L.rootWho, said: L.askTldAt(p.tld, p.tldServer) },
      { who: `.${p.tld}`, said: L.ask(p.nameServer) },
      { who: L.nameServerWho, said: L.resolvesTo(state.domain, p.ip) },
    ];
    return `${label(L.resolverKnows)}<div class="compare" style="margin-top:0">${hops
      .slice(0, n)
      .map((h, k) => `<div${k === n - 1 ? ' class="reveal"' : ""}><span class="lab">${esc(h.who)}</span><span class="val">${esc(h.said)}</span></div>`)
      .join("")}</div>`;
  };

  // One round trip from the resolver to a server and back.
  async function hop(ctx: Ctx, node: "root" | "tld" | "auth", server: string, reply: string, n: number) {
    flow.active("resolver");
    panel.innerHTML = `${label(L.resolverAsks, ` <b>${esc(server)}</b>`)}<pre class="json">${jsonHtml({ name: state.domain, type: "A" })}</pre>`;
    await flow.move(ctx, "resolver", node, q());
    flow.active(node);
    await flow.move(ctx, node, "resolver", reply, n === 3 ? "ok" : "token");
    flow.active("resolver");
    panel.innerHTML = trail(n);
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: L.write,
      button: L.lookItUp,
      validate() {
        const el = input()!;
        el.setCustomValidity(DOMAIN.test(state.domain) ? "" : L.invalid);
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label(L.addressBar)}
          <ui-field class="field"><ui-field-label>${L.domain}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.domain)}" placeholder="shop.com" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => {
          el.setCustomValidity("");
          state.domain = normalize(el.value);
        });
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: L.askingResolver,
      caption: L.browserAsks,
      button: L.askRoot,
      async enter(ctx) {
        light("ask");
        tldLabel.textContent = `.${info().tld}`;
        flow.active("browser");
        panel.innerHTML = `${label(L.query, L.toResolver)}<pre class="json">${jsonHtml({ name: state.domain, type: "A" })}</pre>`;
        await flow.move(ctx, "browser", "resolver", q());
        flow.active("resolver");
        panel.insertAdjacentHTML("beforeend", row(false, L.notCached));
      },
    },
    {
      pending: L.askingRoot,
      caption: () => L.rootDoesntKnow(info().tld),
      button: () => L.askTld(info().tld),
      async enter(ctx) {
        light("root");
        const p = info();
        await hop(ctx, "root", "a.root-servers.net", L.ask(`.${p.tld}`), 1);
      },
    },
    {
      pending: () => L.askingTld(info().tld),
      caption: () => L.tldPoints(info().tld),
      button: L.askNameServer,
      async enter(ctx) {
        light("tld");
        const p = info();
        await hop(ctx, "tld", p.tldServer, L.ask(short(p.nameServer, 14)), 2);
      },
    },
    {
      pending: L.askingNameServer,
      caption: L.nameServerOwns,
      button: L.sendToBrowser,
      async enter(ctx) {
        light("auth");
        const p = info();
        await hop(ctx, "auth", p.nameServer, p.ip, 3);
      },
    },
    {
      pending: L.answering,
      caption: L.resolverCaches,
      button: L.startOver,
      async enter(ctx) {
        light("answer");
        const p = info();
        flow.active("resolver");
        panel.innerHTML = `${label(L.answer, `<a href="#cache">${L.whatCacheDoes}</a>`)}<pre class="json">${jsonHtml({ name: state.domain, type: "A", address: p.ip, ttl: 300 })}</pre>`;
        await flow.move(ctx, "resolver", "browser", p.ip, "ok");
        flow.active("browser");
        panel.insertAdjacentHTML("beforeend", row(true, L.threeAsked));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Records in a zone ---------- */
{
  const nameInput = byId("rr-name") as HTMLInputElement;
  const typeInput = byId("rr-type");
  const out = byId("rr-out");
  const status = byId("rr-status");
  const hint = byId("rr-hint");
  const R = T.records;
  const HINTS: Record<RecordType, string> = R.hints;
  let type: RecordType = "A";
  let first = true;

  const rrHtml = (r: Rr) =>
    `<div class="dns-rr"><span class="n">${esc(r.name)}.</span><span class="t">${r.ttl}</span><span class="y">${r.type}</span><span class="v">${esc(r.value)}</span></div>`;

  function paint() {
    hint.textContent = HINTS[type];
    const name = normalize(nameInput.value);
    const a = lookup(nameInput.value, type);
    const zoneTags = (rows: Rr[]) => rows.map((r) => `r${r.line}`);
    if (a.kind === "empty") {
      out.innerHTML = `<p class="mono dns-muted">${R.writeName}</p>`;
      status.className = "status";
      status.textContent = "";
      lightCode("zone", null);
      lightCode("lookup", null);
      return;
    }
    if (a.kind === "ok") {
      out.innerHTML = a.rows.map(rrHtml).join("");
      const n = a.rows.length - (a.aliased ? a.rows.filter((r) => r.type === "CNAME").length : 0);
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${a.aliased ? R.followedAlias(n, type) : R.found(n, type)}`;
      lightCode("zone", zoneTags(a.rows));
      lightCode("lookup", a.aliased ? ["cname", "hit"] : "hit");
    } else if (a.kind === "nodata") {
      out.innerHTML = a.via.map(rrHtml).join("") || `<p class="mono dns-muted">No records</p>`;
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${esc(R.noType(name, type))}`;
      lightCode("zone", [...zoneTags(a.via), ...zoneTags(lookupRows(name))]);
      lightCode("lookup", a.via.length ? ["cname", "nodata"] : "nodata");
    } else if (a.kind === "nx") {
      out.innerHTML = `<p class="mono dns-muted">No records</p>`;
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${R.nx(APEX)}`;
      lightCode("zone", null);
      lightCode("lookup", "nx");
    } else {
      out.innerHTML = `<p class="mono dns-muted">No records</p>`;
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${R.refused(APEX)}`;
      lightCode("zone", null);
      lightCode("lookup", null);
    }
    if (!first) flash(out);
    first = false;
  }
  // Rows stored under exactly this name, for lighting a NODATA answer.
  const lookupRows = (name: string) => (["A", "AAAA", "CNAME", "MX"] as RecordType[]).flatMap((t) => {
    const a = lookup(name, t);
    return a.kind === "ok" && !a.aliased ? a.rows : [];
  });

  nameInput.addEventListener("input", paint);
  typeInput.addEventListener("valuechange", (e) => {
    type = ((e as CustomEvent<{ value: string | null }>).detail.value ?? type) as RecordType;
    paint();
  });
  paint();
}

/* ---------- 03 The cache ---------- */
{
  const root = byId("flow-cache");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const C = T.cache;
  const TTL = 300;
  const IP = "203.0.113.7";
  const light = (tag: string | string[] | null) => lightCode("cache", tag);

  const cachePanel = (t: number, left: number | null) =>
    label(C.resolverCache, ` <b>${C.clock(clock(t))}</b>`) +
    (left === null
      ? `<p class="mono dns-muted" style="margin:0">${C.empty}</p>`
      : `<div class="dns-entry">
          <div class="compare" style="margin-top:0">
            <div><span class="lab">shop.com A</span><span class="val">${IP}</span></div>
            <div><span class="lab">${C.ttlLeft}</span><span class="val" data-left>${left} s</span></div>
          </div>
          <div class="dns-ttl static"><i data-bar style="transform:scaleX(${left / TTL})"></i></div>
        </div>`);

  // A miss: ask the name servers, store the answer, answer the browser.
  async function miss(ctx: Ctx, t: number) {
    flow.active("browser");
    panel.innerHTML = cachePanel(t, null);
    await flow.move(ctx, "browser", "resolver", "A shop.com?");
    flow.active("resolver");
    panel.insertAdjacentHTML("beforeend", row(false, C.notInCache));
    await flow.move(ctx, "resolver", "servers", "root, .com, ns1");
    flow.active("servers");
    await flow.move(ctx, "servers", "resolver", `${IP} · TTL ${TTL}`, "token");
    flow.active("resolver");
    panel.innerHTML = cachePanel(t, TTL) + row(true, C.storedFor(TTL));
    await flow.move(ctx, "resolver", "browser", IP, "ok");
    flow.active("browser");
  }

  const steps: Step[] = [
    {
      caption: C.startsEmpty,
      button: C.lookUp,
      enter() {
        flow.active(null);
        panel.innerHTML = cachePanel(0, null);
      },
    },
    {
      pending: C.walking,
      caption: C.miss(TTL),
      button: C.askAgainLater,
      async enter(ctx) {
        light(["check", "miss", "store"]);
        await miss(ctx, 0);
      },
    },
    {
      pending: C.checking,
      caption: C.hit,
      button: C.wait5,
      async enter(ctx) {
        light(["check", "hit"]);
        flow.active("browser");
        panel.innerHTML = cachePanel(60, TTL - 60);
        await flow.move(ctx, "browser", "resolver", "A shop.com?");
        flow.active("resolver");
        panel.insertAdjacentHTML("beforeend", row(true, C.found(TTL - 60)));
        await flow.move(ctx, "resolver", "browser", IP, "ok");
        flow.active("browser");
      },
    },
    {
      pending: C.timePasses,
      caption: C.runsOut,
      button: C.askAgain,
      async enter(ctx) {
        light("expire");
        flow.active("resolver");
        panel.innerHTML = cachePanel(60, TTL - 60);
        const bar = panel.querySelector<HTMLElement>("[data-bar]")!;
        const leftEl = panel.querySelector<HTMLElement>("[data-left]")!;
        const clockEl = panel.querySelector<HTMLElement>(".panel-label b")!;
        const ticks = 12;
        const dur = 2400;
        const countdown = async () => {
          for (let k = 1; k <= ticks; k++) {
            await ctx.wait(dur / ticks);
            const t = 60 + (300 * k) / ticks;
            clockEl.textContent = C.clock(clock(t));
            leftEl.textContent = `${Math.max(0, TTL - t)} s`;
          }
        };
        await Promise.all([
          ctx.animate(bar, [{ transform: `scaleX(${(TTL - 60) / TTL})` }, { transform: "scaleX(0)", offset: 0.8 }, { transform: "scaleX(0)" }], {
            duration: dur,
            easing: "linear",
            fill: "forwards",
          }),
          countdown(),
        ]);
        panel.querySelector(".dns-entry")!.classList.add("expired");
        panel.insertAdjacentHTML("beforeend", row(false, C.expired));
      },
    },
    {
      pending: C.walkingAgain,
      caption: C.missAgain(TTL),
      button: C.startOver,
      async enter(ctx) {
        light(["check", "expire", "miss", "store"]);
        await miss(ctx, 360);
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      flow.node("servers").toggleAttribute("data-dim", i === 2 || i === 3);
      if (i === 0) light(null);
    },
  }).go(0);
}

/* ---------- 04 Pick a TTL ---------- */
{
  const ttlInput = byId("ttl-input");
  const clockEl = byId("ttl-clock");
  const originEl = byId("ttl-origin");
  const cachedEl = byId("ttl-cached");
  const bar = byId("ttl-bar");
  const status = byId("ttl-status");
  const logEl = byId("ttl-log");
  const moveWrap = byId("ttl-move");
  const X = T.ttl;
  const IPS = ["203.0.113.7", "198.51.100.20"];
  const state = {
    now: 0,
    ttl: 300,
    origin: IPS[0],
    cached: null as { address: string; expires: number; ttl: number } | null,
    log: [] as { at: number; kind: "miss" | "hit" | "stale"; address: string }[],
  };
  const span = (s: number) => (s >= 3600 ? X.hours(s / 3600) : s >= 60 ? X.mins(s / 60) : X.secs(s));
  const alive = () => !!state.cached && state.now < state.cached.expires;
  const say = (cls: "" | "ok" | "bad", text: string, icon?: "check" | "x" | "clock" | "warning") => {
    status.className = `status ${cls}`;
    status.innerHTML = (icon ? svg(icon) : "") + esc(text);
  };

  function paint() {
    clockEl.textContent = clock(state.now);
    originEl.textContent = `${state.origin} · TTL ${span(state.ttl)}`;
    const c = state.cached;
    if (!c) {
      cachedEl.textContent = X.empty;
      cachedEl.className = "val dns-muted";
    } else if (!alive()) {
      cachedEl.textContent = `${c.address} · ${X.expired}`;
      cachedEl.className = "val dns-muted";
    } else {
      const stale = c.address !== state.origin;
      cachedEl.textContent = `${c.address} · ${X.left(clock(c.expires - state.now))}${stale ? ` · ${X.stale}` : ""}`;
      cachedEl.className = `val${stale ? " bad" : ""}`;
    }
    bar.style.transform = `scaleX(${c && alive() ? (c.expires - state.now) / c.ttl : 0})`;
    bar.classList.toggle("bad", !!c && alive() && c.address !== state.origin);
    logEl.innerHTML = state.log
      .map(
        (l) =>
          `<div class="${l.kind}"><span class="at">${clock(l.at)}</span><span class="k">${X.kinds[l.kind]}</span><span>${l.address}</span><span class="ms">${l.kind === "miss" ? "120 ms" : "1 ms"}</span></div>`,
      )
      .join("");
  }

  byId("ttl-lookup").addEventListener("action", () => {
    let kind: "miss" | "hit" | "stale";
    if (alive()) {
      const c = state.cached!;
      kind = c.address === state.origin ? "hit" : "stale";
      if (kind === "hit") say("ok", X.hit(clock(c.expires - state.now)), "check");
      else say("bad", X.staleSays(c.address, state.origin), "x");
      lightCode("ttl", "hit");
    } else {
      kind = "miss";
      state.cached = { address: state.origin, expires: state.now + state.ttl, ttl: state.ttl };
      say("", X.missed(span(state.ttl)), "clock");
      lightCode("ttl", "miss");
    }
    state.log = [{ at: state.now, kind, address: state.cached!.address }, ...state.log].slice(0, 5);
    paint();
    flash(logEl.firstElementChild);
  });

  const wait = (min: number) => {
    const was = alive();
    state.now += min * 60;
    paint();
    flash(clockEl);
    if (was && !alive()) say("", X.ranOut, "clock");
    else say("", X.later(min), "clock");
    lightCode("ttl", null);
  };
  byId("ttl-wait1").addEventListener("action", () => wait(1));
  byId("ttl-wait10").addEventListener("action", () => wait(10));

  moveWrap.addEventListener("action", () => {
    state.origin = state.origin === IPS[0] ? IPS[1] : IPS[0];
    moveWrap.querySelector("button")!.textContent = state.origin === IPS[0] ? X.move : X.moveBack;
    paint();
    flash(originEl);
    if (alive() && state.cached!.address !== state.origin) say("bad", X.movedStale(state.origin), "warning");
    else say("", X.moved(state.origin), "check");
    lightCode("ttl", "move");
  });

  ttlInput.addEventListener("valuechange", (e) => {
    const v = Number((e as CustomEvent<{ value: string | null }>).detail.value);
    if (!v || v === state.ttl) return;
    state.ttl = v;
    paint();
    say("", X.newTtl, "clock");
    lightCode("ttl", "ttl");
  });

  say("", X.start);
  paint();
}
