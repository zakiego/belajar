import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { APEX, DOMAIN, clock, lookup, normalize, parts, type RecordType, type Rr } from "./zone";

const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${esc(text)}</div>`;

/* ---------- 01 One recursive lookup ---------- */
{
  const root = byId("flow-lookup");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const tldLabel = flow.node("tld").querySelector<HTMLElement>(".node-label")!;
  const state = { domain: "" };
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
      { who: "root", said: `ask .${p.tld} at ${p.tldServer}` },
      { who: `.${p.tld}`, said: `ask ${p.nameServer}` },
      { who: "name server", said: `${state.domain} is ${p.ip}` },
    ];
    return `${label("What the resolver knows")}<div class="compare" style="margin-top:0">${hops
      .slice(0, n)
      .map((h, k) => `<div${k === n - 1 ? ' class="reveal"' : ""}><span class="lab">${esc(h.who)}</span><span class="val">${esc(h.said)}</span></div>`)
      .join("")}</div>`;
  };

  // One round trip from the resolver to a server and back.
  async function hop(ctx: Ctx, node: "root" | "tld" | "auth", server: string, reply: string, n: number) {
    flow.active("resolver");
    panel.innerHTML = `${label("Resolver asks", ` <b>${esc(server)}</b>`)}<pre class="json">${jsonHtml({ name: state.domain, type: "A" })}</pre>`;
    await flow.move(ctx, "resolver", node, q());
    flow.active(node);
    await flow.move(ctx, node, "resolver", reply, n === 3 ? "ok" : "token");
    flow.active("resolver");
    panel.innerHTML = trail(n);
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Write a domain, then look it up",
      button: "Look it up",
      validate() {
        const el = input()!;
        el.setCustomValidity(DOMAIN.test(state.domain) ? "" : "Write a domain like shop.com");
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label("Address bar")}
          <ui-field class="field"><ui-field-label>Domain</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.domain)}" placeholder="shop.com" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>`;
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
      pending: "Asking the resolver…",
      caption: "The browser asks its resolver, which has nothing cached yet",
      button: "Ask the root",
      async enter(ctx) {
        light("ask");
        tldLabel.textContent = `.${info().tld}`;
        flow.active("browser");
        panel.innerHTML = `${label("Query", " <b>to 1.1.1.1</b>")}<pre class="json">${jsonHtml({ name: state.domain, type: "A" })}</pre>`;
        await flow.move(ctx, "browser", "resolver", q());
        flow.active("resolver");
        panel.insertAdjacentHTML("beforeend", row(false, "Not in the resolver's cache"));
      },
    },
    {
      pending: "Asking the root…",
      caption: () => `The root doesn't know, but it knows who runs .${info().tld}`,
      button: () => `Ask .${info().tld}`,
      async enter(ctx) {
        light("root");
        const p = info();
        await hop(ctx, "root", "a.root-servers.net", `ask .${p.tld}`, 1);
      },
    },
    {
      pending: () => `Asking .${info().tld}…`,
      caption: () => `.${info().tld} points to the domain's own name server`,
      button: "Ask the name server",
      async enter(ctx) {
        light("tld");
        const p = info();
        await hop(ctx, "tld", p.tldServer, `ask ${short(p.nameServer, 14)}`, 2);
      },
    },
    {
      pending: "Asking the name server…",
      caption: "The name server owns the domain, so it has the answer",
      button: "Send it to the browser",
      async enter(ctx) {
        light("auth");
        const p = info();
        await hop(ctx, "auth", p.nameServer, p.ip, 3);
      },
    },
    {
      pending: "Answering…",
      caption: "The resolver caches the answer and hands it back",
      button: "Start over",
      async enter(ctx) {
        light("answer");
        const p = info();
        flow.active("resolver");
        panel.innerHTML = `${label("Answer", `<a href="#cache">What the cache does ↓</a>`)}<pre class="json">${jsonHtml({ name: state.domain, type: "A", address: p.ip, ttl: 300 })}</pre>`;
        await flow.move(ctx, "resolver", "browser", p.ip, "ok");
        flow.active("browser");
        panel.insertAdjacentHTML("beforeend", row(true, "3 servers asked. Now the browser can connect"));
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
  const HINTS: Record<RecordType, string> = {
    A: "A gives an IPv4 address",
    AAAA: "AAAA gives an IPv6 address",
    CNAME: "CNAME says this name is an alias for another name",
    MX: "MX says which server takes email for the domain",
  };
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
      out.innerHTML = `<p class="mono dns-muted">Write a name from the zone</p>`;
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
      status.innerHTML = `${svg("check")}${a.aliased ? `Followed the alias, then found ${n} ${type}` : `${n} ${type} record${n > 1 ? "s" : ""}`}`;
      lightCode("zone", zoneTags(a.rows));
      lightCode("lookup", a.aliased ? ["cname", "hit"] : "hit");
    } else if (a.kind === "nodata") {
      out.innerHTML = a.via.map(rrHtml).join("") || `<p class="mono dns-muted">No records</p>`;
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${esc(name)} exists, but has no ${type} record`;
      lightCode("zone", [...zoneTags(a.via), ...zoneTags(lookupRows(name))]);
      lightCode("lookup", a.via.length ? ["cname", "nodata"] : "nodata");
    } else if (a.kind === "nx") {
      out.innerHTML = `<p class="mono dns-muted">No records</p>`;
      status.className = "status bad";
      status.innerHTML = `${svg("x")}NXDOMAIN: no such name in ${APEX}`;
      lightCode("zone", null);
      lightCode("lookup", "nx");
    } else {
      out.innerHTML = `<p class="mono dns-muted">No records</p>`;
      status.className = "status bad";
      status.innerHTML = `${svg("x")}This server only answers for ${APEX}`;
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
  const TTL = 300;
  const IP = "203.0.113.7";
  const light = (tag: string | string[] | null) => lightCode("cache", tag);

  const cachePanel = (t: number, left: number | null) =>
    label("Resolver cache", ` <b>clock ${clock(t)}</b>`) +
    (left === null
      ? `<p class="mono dns-muted" style="margin:0">empty</p>`
      : `<div class="dns-entry">
          <div class="compare" style="margin-top:0">
            <div><span class="lab">shop.com A</span><span class="val">${IP}</span></div>
            <div><span class="lab">TTL left</span><span class="val" data-left>${left} s</span></div>
          </div>
          <div class="dns-ttl static"><i data-bar style="transform:scaleX(${left / TTL})"></i></div>
        </div>`);

  // A miss: ask the name servers, store the answer, answer the browser.
  async function miss(ctx: Ctx, t: number) {
    flow.active("browser");
    panel.innerHTML = cachePanel(t, null);
    await flow.move(ctx, "browser", "resolver", "A shop.com?");
    flow.active("resolver");
    panel.insertAdjacentHTML("beforeend", row(false, "Not in the cache"));
    await flow.move(ctx, "resolver", "servers", "root, .com, ns1");
    flow.active("servers");
    await flow.move(ctx, "servers", "resolver", `${IP} · TTL ${TTL}`, "token");
    flow.active("resolver");
    panel.innerHTML = cachePanel(t, TTL) + row(true, `Stored for ${TTL} s`);
    await flow.move(ctx, "resolver", "browser", IP, "ok");
    flow.active("browser");
  }

  const steps: Step[] = [
    {
      caption: "The resolver's cache starts empty",
      button: "Look up shop.com",
      enter() {
        flow.active(null);
        panel.innerHTML = cachePanel(0, null);
      },
    },
    {
      pending: "Walking the tree…",
      caption: `A miss: the resolver asks the name servers and keeps the answer ${TTL} s`,
      button: "Ask again a minute later",
      async enter(ctx) {
        light(["check", "miss", "store"]);
        await miss(ctx, 0);
      },
    },
    {
      pending: "Checking the cache…",
      caption: "A hit: the resolver answers alone, nobody else is asked",
      button: "Wait 5 minutes",
      async enter(ctx) {
        light(["check", "hit"]);
        flow.active("browser");
        panel.innerHTML = cachePanel(60, TTL - 60);
        await flow.move(ctx, "browser", "resolver", "A shop.com?");
        flow.active("resolver");
        panel.insertAdjacentHTML("beforeend", row(true, `Found, ${TTL - 60} s left. Answered in 1 ms`));
        await flow.move(ctx, "resolver", "browser", IP, "ok");
        flow.active("browser");
      },
    },
    {
      pending: "Time passes…",
      caption: "The TTL runs out, so the resolver drops the answer",
      button: "Ask again",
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
            clockEl.textContent = `clock ${clock(t)}`;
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
        panel.insertAdjacentHTML("beforeend", row(false, "Expired. The next lookup starts over"));
      },
    },
    {
      pending: "Walking the tree again…",
      caption: `A miss again: a fresh answer and a fresh ${TTL} s`,
      button: "Start over",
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
  const IPS = ["203.0.113.7", "198.51.100.20"];
  const state = {
    now: 0,
    ttl: 300,
    origin: IPS[0],
    cached: null as { address: string; expires: number; ttl: number } | null,
    log: [] as { at: number; kind: "miss" | "hit" | "stale"; address: string }[],
  };
  const span = (s: number) => (s >= 3600 ? `${s / 3600} h` : s >= 60 ? `${s / 60} min` : `${s} s`);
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
      cachedEl.textContent = "empty";
      cachedEl.className = "val dns-muted";
    } else if (!alive()) {
      cachedEl.textContent = `${c.address} · expired`;
      cachedEl.className = "val dns-muted";
    } else {
      const stale = c.address !== state.origin;
      cachedEl.textContent = `${c.address} · ${clock(c.expires - state.now)} left${stale ? " · stale" : ""}`;
      cachedEl.className = `val${stale ? " bad" : ""}`;
    }
    bar.style.transform = `scaleX(${c && alive() ? (c.expires - state.now) / c.ttl : 0})`;
    bar.classList.toggle("bad", !!c && alive() && c.address !== state.origin);
    logEl.innerHTML = state.log
      .map(
        (l) =>
          `<div class="${l.kind}"><span class="at">${clock(l.at)}</span><span class="k">${l.kind}</span><span>${l.address}</span><span class="ms">${l.kind === "miss" ? "120 ms" : "1 ms"}</span></div>`,
      )
      .join("");
  }

  byId("ttl-lookup").addEventListener("action", () => {
    let kind: "miss" | "hit" | "stale";
    if (alive()) {
      const c = state.cached!;
      kind = c.address === state.origin ? "hit" : "stale";
      if (kind === "hit") say("ok", `Hit: from the cache in 1 ms, ${clock(c.expires - state.now)} left`, "check");
      else say("bad", `Stale: the cache says ${c.address}, but the site is at ${state.origin}`, "x");
      lightCode("ttl", "hit");
    } else {
      kind = "miss";
      state.cached = { address: state.origin, expires: state.now + state.ttl, ttl: state.ttl };
      say("", `Miss: asked the name servers, cached for ${span(state.ttl)}`, "clock");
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
    if (was && !alive()) say("", "The TTL ran out. The next lookup asks again", "clock");
    else say("", `${min} min later`, "clock");
    lightCode("ttl", null);
  };
  byId("ttl-wait1").addEventListener("action", () => wait(1));
  byId("ttl-wait10").addEventListener("action", () => wait(10));

  moveWrap.addEventListener("action", () => {
    state.origin = state.origin === IPS[0] ? IPS[1] : IPS[0];
    moveWrap.querySelector("button")!.textContent = state.origin === IPS[0] ? "Move the site" : "Move it back";
    paint();
    flash(originEl);
    if (alive() && state.cached!.address !== state.origin) say("bad", `Moved to ${state.origin}. The cache doesn't know yet`, "warning");
    else say("", `Moved to ${state.origin}`, "check");
    lightCode("ttl", "move");
  });

  ttlInput.addEventListener("valuechange", (e) => {
    const v = Number((e as CustomEvent<{ value: string | null }>).detail.value);
    if (!v || v === state.ttl) return;
    state.ttl = v;
    paint();
    say("", `New TTL. Resolvers get it the next time they ask`, "clock");
    lightCode("ttl", "ttl");
  });

  say("", "Look up shop.com to fill the cache");
  paint();
}
