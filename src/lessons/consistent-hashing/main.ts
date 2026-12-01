import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, label } from "../../kit/util";
import { copy } from "./copy";
import { KEYS, SERVERS, buildRing, compare, hash32, hex, loads, modOwner, ringOwner, turn } from "./ring";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const pct = (h: number) => Math.round(turn(h) * 100);
const colorOf = (s: string | null) => (s ? `var(--ch-${SERVERS.indexOf(s)})` : "var(--muted)");
const named = (s: string | null) => (s ? `<span style="color:${colorOf(s)}">${esc(s)}</span>` : T.tryIt.none);

/* ---------- The ring drawing, shared by the first two demos ---------- */

const C = 150;
const R = 100;
const at = (t: number, r = R) => [C + r * Math.sin(2 * Math.PI * t), C - r * Math.cos(2 * Math.PI * t)].map((n) => +n.toFixed(2));

type Dot = { h: number; owner: string | null; moved?: boolean };
type RingView = {
  servers: string[];
  keys?: Dot[];
  track?: { h: number; label: string; owner: string | null; arc: boolean };
  // what rises in on this paint: a server name, "keys" or "track"
  fresh?: string | null;
};

function ringSvg(v: RingView) {
  const parts: string[] = [`<circle class="ch-base" cx="${C}" cy="${C}" r="${R}"/>`];
  const [tx, ty] = at(0, R + 10);
  parts.push(`<line class="ch-tick" x1="${tx}" y1="${ty - 4}" x2="${tx}" y2="${ty + 14}"/><text class="ch-zero" x="${tx}" y="${ty - 8}" text-anchor="middle">0</text>`);

  if (v.track?.arc && v.track.owner) {
    const p = buildRing(v.servers).find((x) => x.server === v.track!.owner)!;
    const span = (turn(p.pos) - turn(v.track.h) + 1) % 1;
    const [x1, y1] = at(turn(v.track.h));
    const [x2, y2] = at(turn(p.pos));
    if (span > 0) parts.push(`<path class="ch-arc" pathLength="1" style="stroke:${colorOf(v.track.owner)}" d="M${x1} ${y1}A${R} ${R} 0 ${span > 0.5 ? 1 : 0} 1 ${x2} ${y2}"/>`);
  }
  (v.keys ?? []).forEach((k, i) => {
    const [x, y] = at(turn(k.h));
    const rise = v.fresh === "keys" ? ` reveal" style="--d:${i * 40}ms` : "";
    parts.push(`<circle class="ch-key${k.moved ? " moved" : ""}${rise}" cx="${x}" cy="${y}" r="${k.moved ? 5 : 4}" fill="${colorOf(k.owner)}"/>`);
  });
  for (const p of buildRing(v.servers)) {
    const t = turn(p.pos);
    const [x, y] = at(t);
    const [lx, ly] = at(t, R + 24);
    const anchor = lx > C + 12 ? "start" : lx < C - 12 ? "end" : "middle";
    const rise = v.fresh === p.server ? " reveal" : "";
    parts.push(
      `<g class="ch-server${rise}"><circle cx="${x}" cy="${y}" r="8" fill="${colorOf(p.server)}"/><text x="${lx}" y="${ly}" text-anchor="${anchor}" dominant-baseline="middle">${esc(p.server)}</text></g>`,
    );
  }
  if (v.track) {
    const t = turn(v.track.h);
    const [x, y] = at(t);
    const [lx, ly] = at(t, R - 26);
    const rise = v.fresh === "track" ? " reveal" : "";
    parts.push(
      `<g class="ch-track${rise}"><circle cx="${x}" cy="${y}" r="6"/><text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle">${esc(v.track.label)}</text></g>`,
    );
  }
  return `<svg viewBox="0 0 ${C * 2} ${C * 2}" aria-hidden="true">${parts.join("")}</svg>`;
}

const ownerOf = (servers: string[], h: number) => ringOwner(buildRing(servers), h)?.server ?? null;

/* ---------- 01 Keys on a hash ring ---------- */
{
  const root = byId("flow-ring");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const draw = byId("ring-a");
  const G = T.ring;
  const S3 = SERVERS.slice(0, 3);
  const S4 = SERVERS.slice();
  const S5 = ["kv-a", "kv-c", "kv-d"];
  const KEY = "user:7";
  const KH = hash32(KEY);
  const keys = KEYS(20);
  const light = (tag: string | null, mod = false) => {
    lightCode("ring", tag);
    lightCode("mod", mod ? "mod" : null);
  };
  const dots = (servers: string[], prev?: string[]): Dot[] =>
    keys.map((k) => {
      const h = hash32(k);
      const owner = ownerOf(servers, h);
      return { h, owner, moved: prev ? ownerOf(prev, h) !== owner : false };
    });
  const serverTable = (servers: string[]) =>
    `${label(T.page.servers)}<div class="compare" style="margin-top:0">${servers
      .map((s) => `<div><span class="lab">${named(s)}</span><span class="val">${hex(hash32(s))} · ${G.pct(pct(hash32(s)))}</span></div>`)
      .join("")}</div>`;
  const movedTable = (before: string[], after: string[]) => {
    const c = compare(keys, before, after, 1);
    const r = c.ring.filter((m) => m.moved).length;
    const m = c.mod.filter((m) => m.moved).length;
    return {
      r,
      html: `<div class="compare" style="margin-top:0">
        <div><span class="lab">${G.ringMoves}</span><span class="val ch-good">${G.moved(r, keys.length)}</span></div>
        <div><span class="lab">${G.modMoves}</span><span class="val bad">${G.moved(m, keys.length)}</span></div>
      </div>`,
    };
  };

  const steps: Step[] = [
    {
      caption: G.threeServers,
      button: G.hashKey,
      enter() {
        light("servers");
        draw.innerHTML = ringSvg({ servers: S3 });
        panel.innerHTML = serverTable(S3);
      },
    },
    {
      caption: G.keyLands,
      button: G.findServer,
      enter() {
        light("key");
        draw.innerHTML = ringSvg({ servers: S3, track: { h: KH, label: KEY, owner: null, arc: false }, fresh: "track" });
        panel.innerHTML = `${label(KEY)}<div class="compare" style="margin-top:0">
          <div><span class="lab">${G.hashLab}</span><span class="val">${hex(KH)}</span></div>
          <div><span class="lab">${G.position}</span><span class="val">${G.pct(pct(KH))}</span></div>
        </div>`;
      },
    },
    {
      caption: G.walk(ownerOf(S3, KH)!),
      button: G.placeMany,
      async enter(ctx) {
        light("walk");
        const owner = ownerOf(S3, KH);
        draw.innerHTML = ringSvg({ servers: S3, track: { h: KH, label: KEY, owner, arc: true } });
        panel.innerHTML = `${label(KEY)}<div class="compare" style="margin-top:0">
          <div><span class="lab">${G.hashLab}</span><span class="val">${hex(KH)}</span></div>
          <div><span class="lab">${G.position}</span><span class="val">${G.pct(pct(KH))}</span></div>
        </div>`;
        await ctx.wait(1100);
        panel.insertAdjacentHTML("beforeend", `<div class="compare reveal"><div><span class="lab">${G.owner}</span><span class="val">${named(owner)}</span></div></div>`);
      },
    },
    {
      caption: G.every,
      button: G.addD,
      enter() {
        light("many");
        const d = dots(S3);
        draw.innerHTML = ringSvg({ servers: S3, keys: d, fresh: "keys" });
        panel.innerHTML = `${label(G.perServer)}<div class="compare" style="margin-top:0">${S3.map(
          (s) => `<div><span class="lab">${named(s)}</span><span class="val">${d.filter((x) => x.owner === s).length}</span></div>`,
        ).join("")}</div>`;
      },
    },
    {
      caption: () => G.added(movedTable(S3, S4).r, keys.length),
      button: G.removeB,
      async enter(ctx) {
        light("add", true);
        draw.innerHTML = ringSvg({ servers: S4, keys: dots(S3), fresh: "kv-d" });
        panel.innerHTML = serverTable(S4);
        await ctx.wait(900);
        draw.innerHTML = ringSvg({ servers: S4, keys: dots(S4, S3) });
        panel.innerHTML = `${label(G.vsMod)}${movedTable(S3, S4).html}`;
      },
    },
    {
      caption: () => G.removed(movedTable(S4, S5).r),
      button: G.startOver,
      async enter(ctx) {
        light("remove", true);
        draw.innerHTML = ringSvg({ servers: S4, keys: dots(S4) });
        await ctx.wait(500);
        draw.innerHTML = ringSvg({ servers: S5, keys: dots(S5, S4) });
        panel.innerHTML = `${label(G.vsModRemove)}${movedTable(S4, S5).html}`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Look up a key, flip servers ---------- */
{
  const Y = T.tryIt;
  const G0 = T.ring;
  const input = byId("ch-key") as HTMLInputElement;
  const draw = byId("ring-b");
  const lookupEl = byId("ch-lookup");
  const status = byId("ch-status");
  const keys = KEYS(20);
  const on = new Set(SERVERS.slice(0, 3));
  let moved = new Set<string>();
  let fresh: string | null = null;
  const active = () => SERVERS.filter((s) => on.has(s));

  function paint() {
    const servers = active();
    const key = input.value.trim();
    const kd: Dot[] = keys.map((k) => {
      const h = hash32(k);
      return { h, owner: ownerOf(servers, h), moved: moved.has(k) };
    });
    const h = key ? hash32(key) : 0;
    const owner = key ? ownerOf(servers, h) : null;
    draw.innerHTML = ringSvg({ servers, keys: kd, track: key ? { h, label: key.length > 12 ? `${key.slice(0, 11)}…` : key, owner, arc: !!owner } : undefined, fresh });
    fresh = null;
    if (!key) {
      lookupEl.innerHTML = `<div><span class="lab">${G0.hashLab}</span><span class="val ch-muted">${Y.typeKey}</span></div>`;
      return;
    }
    const mod = modOwner(servers, h);
    lookupEl.innerHTML = `
      <div><span class="lab">${G0.hashLab}</span><span class="val">${hex(h)} · ${G0.pct(pct(h))}</span></div>
      <div><span class="lab">${T.page.servers}</span><span class="val">${servers.length ? servers.join(", ") : Y.none}</span></div>
      <div><span class="lab">${G0.ringMoves}</span><span class="val">${named(owner)}</span></div>
      <div><span class="lab">hash % ${servers.length}</span><span class="val">${servers.length ? `${h % servers.length} → ${named(mod)}` : Y.none}</span></div>`;
  }

  input.addEventListener("input", () => {
    paint();
    lightCode("lookup", input.value.trim() ? ["ring", "mod"] : null);
  });
  draw.parentElement!.querySelectorAll<HTMLElement>("ui-switch").forEach((sw) => {
    sw.addEventListener("checkedchange", (e) => {
      const name = sw.dataset.server!;
      const before = active();
      const turnedOn = !!(e as CustomEvent<{ value: boolean }>).detail.value;
      if (turnedOn) on.add(name);
      else on.delete(name);
      const after = active();
      const key = input.value.trim();
      const all = key ? [...keys, key] : keys;
      const c = compare(all, before, after, 1);
      moved = new Set(c.ring.filter((m) => m.moved && m.after !== null).map((m) => m.key));
      fresh = turnedOn ? name : null;
      paint();
      if (!after.length) {
        status.className = "status bad";
        status.innerHTML = `${svg("warning")}${Y.noServers}`;
        return;
      }
      const r = c.ring.slice(0, keys.length).filter((m) => m.moved).length;
      const m = c.mod.slice(0, keys.length).filter((m) => m.moved).length;
      const text = (turnedOn ? Y.turnedOn : Y.turnedOff)(name, r, m, keys.length);
      const mine = key ? ` · ${Y.yours(c.ring[keys.length].moved)}` : "";
      status.className = `status ${r <= m ? "ok" : "bad"}`;
      status.innerHTML = `${svg(turnedOn ? "check" : "x")}${esc(text + mine)}`;
      lightCode("lookup", ["ring", "mod"]);
    });
  });
  paint();
  status.className = "status";
  status.textContent = Y.typeKey;
}

/* ---------- 03 Add one server to a big cluster ---------- */
{
  const S = T.scale;
  const keys = KEYS(10000);
  const nVal = byId("sc-n-val");
  const stepEl = byId("sc-step");
  const movedEl = byId("sc-moved");
  const loadsEl = byId("sc-loads");
  const spreadEl = byId("sc-spread");
  const status = byId("sc-status");
  const names = (n: number) => Array.from({ length: n }, (_, i) => `cache-${i + 1}`);
  let n = 4;
  let v = 1;

  const bar = (lab: string, share: number, cls: string, text: string) =>
    `<div class="ch-bar ${cls}"><span class="ch-bar-lab">${lab}</span><span class="ch-track"><i style="transform:scaleX(${share})"></i></span><span class="ch-bar-val">${text}</span></div>`;

  function paint() {
    const before = names(n);
    const c = compare(keys, before, names(n + 1), v);
    const ring = c.ring.filter((m) => m.moved).length / keys.length;
    const mod = c.mod.filter((m) => m.moved).length / keys.length;
    const ideal = 1 / (n + 1);
    nVal.textContent = String(n);
    stepEl.textContent = `${n} → ${n + 1}`;
    const p = (x: number) => S.pct(Math.round(x * 100));
    movedEl.innerHTML = bar(S.modulo, mod, "bad", p(mod)) + bar(S.ring, ring, "good", p(ring)) + bar(S.ideal, ideal, "", p(ideal));

    const count = loads(keys, before, v);
    const vals = [...count.values()];
    const hi = Math.max(...vals);
    const lo = Math.min(...vals);
    loadsEl.innerHTML = before.map((s) => bar(s, count.get(s)! / hi, "", formatNumber(count.get(s)!))).join("");
    spreadEl.textContent = `${S.spread(lo, hi)} · ${S.even(Math.round(keys.length / n))}`;

    const lumpy = hi > lo * 2;
    status.className = `status ${lumpy ? "bad" : "ok"}`;
    status.innerHTML = lumpy ? `${svg("warning")}${S.lumpy}` : `${svg("check")}${S.good}`;
    lightCode("vnodes", v === 1 ? "one" : "many");
  }

  byId("sc-n").addEventListener("valuechange", (e) => {
    n = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  byId("sc-v").addEventListener("valuechange", (e) => {
    v = Number((e as CustomEvent<{ value: string | null }>).detail.value ?? v);
    paint();
  });
  paint();
}
