// A simulated service worker, cache and network. No DOM: main.ts renders what these return.

export type Strategy = "cache-first" | "network-first" | "swr" | "network-only";
export type Net = "online" | "slow" | "offline";

// How long each source takes, in ms. An offline fetch rejects right away.
export const MS = { cache: 4, online: 180, slow: 2400, offline: 0 } as const;

export type Trace =
  | { k: "match"; hit: number | null }
  | { k: "fetch"; net: Net; got: number | null; bg?: boolean }
  | { k: "put"; v: number; bg?: boolean }
  | { k: "respond"; from: "cache" | "network" | "error"; v: number | null };

export type FetchResult = {
  got: number | null; // version the page receives, null for a network error
  from: "cache" | "network" | "error";
  ms: number; // how long the page waits
  cache: number | null; // what the cache holds afterwards
  trace: Trace[];
  tags: string[]; // code lines to light
};

// One fetch of /api/news through the worker. `cached` is the stored version, `server` the live one.
export function handle(strategy: Strategy, net: Net, cached: number | null, server: number): FetchResult {
  const trace: Trace[] = [];
  const up = net !== "offline";
  let cache = cached;
  const viaNetwork = (store: boolean, tags: string[]): FetchResult => {
    trace.push({ k: "fetch", net, got: up ? server : null });
    if (!up) {
      trace.push({ k: "respond", from: "error", v: null });
      return { got: null, from: "error", ms: MS.offline, cache, trace, tags };
    }
    if (store) {
      cache = server;
      trace.push({ k: "put", v: server });
    }
    trace.push({ k: "respond", from: "network", v: server });
    return { got: server, from: "network", ms: MS[net], cache, trace, tags };
  };

  if (strategy === "network-only") return viaNetwork(false, ["only"]);

  if (strategy === "cache-first") {
    trace.push({ k: "match", hit: cached });
    if (cached !== null) {
      trace.push({ k: "respond", from: "cache", v: cached });
      return { got: cached, from: "cache", ms: MS.cache, cache, trace, tags: ["cf", "cf-hit"] };
    }
    return viaNetwork(true, ["cf", "cf-miss"]);
  }

  if (strategy === "network-first") {
    if (up) return viaNetwork(true, ["nf", "nf-net"]);
    trace.push({ k: "fetch", net, got: null });
    trace.push({ k: "match", hit: cached });
    if (cached !== null) {
      trace.push({ k: "respond", from: "cache", v: cached });
      return { got: cached, from: "cache", ms: MS.offline + MS.cache, cache, trace, tags: ["nf", "nf-fallback"] };
    }
    trace.push({ k: "respond", from: "error", v: null });
    return { got: null, from: "error", ms: MS.offline, cache, trace, tags: ["nf", "nf-fallback"] };
  }

  // stale-while-revalidate: answer from the cache now, refresh it in the background
  trace.push({ k: "match", hit: cached });
  if (cached === null) return viaNetwork(true, ["swr", "swr-miss"]);
  trace.push({ k: "respond", from: "cache", v: cached });
  trace.push({ k: "fetch", net, got: up ? server : null, bg: true });
  if (up) {
    cache = server;
    trace.push({ k: "put", v: server, bg: true });
  }
  return { got: cached, from: "cache", ms: MS.cache, cache, trace, tags: ["swr", "swr-hit"] };
}

/* ---------- Lifecycle: install, wait, activate ---------- */

export type Life = {
  active: number;
  waiting: number | null;
  tabs: number[]; // the worker version controlling each open tab
  skip: boolean; // sw.js calls skipWaiting() in its install handler
  next: number;
};

export type LifeEvent = "waiting" | "replaced" | "activated" | "skipped" | "opened" | "closed" | "reloaded" | "full" | "none";

export const MAX_TABS = 3;
export const startLife = (): Life => ({ active: 1, waiting: null, tabs: [1], skip: false, next: 2 });

// Once no tab is controlled by the old worker, the waiting one takes over.
function settle(s: Life): boolean {
  if (s.waiting !== null && s.tabs.length === 0) {
    s.active = s.waiting;
    s.waiting = null;
    return true;
  }
  return false;
}

export function deploy(prev: Life): { s: Life; e: LifeEvent } {
  const s = { ...prev, tabs: [...prev.tabs] };
  const v = s.next++;
  if (s.skip) {
    // skipWaiting(): activate now, and the open tabs switch to it mid-session
    s.active = v;
    s.waiting = null;
    s.tabs = s.tabs.map(() => v);
    return { s, e: "skipped" };
  }
  const replaced = s.waiting !== null;
  s.waiting = v;
  if (settle(s)) return { s, e: "activated" };
  return { s, e: replaced ? "replaced" : "waiting" };
}

export function openTab(prev: Life): { s: Life; e: LifeEvent } {
  if (prev.tabs.length >= MAX_TABS) return { s: prev, e: "full" };
  const s = { ...prev, tabs: [...prev.tabs, prev.active] };
  return { s, e: "opened" };
}

export function closeTab(prev: Life): { s: Life; e: LifeEvent } {
  if (!prev.tabs.length) return { s: prev, e: "none" };
  const s = { ...prev, tabs: prev.tabs.slice(0, -1) };
  return { s, e: settle(s) ? "activated" : "closed" };
}

// A reload overlaps the old page and the new one, so the old worker never loses its last client.
export function reloadTabs(prev: Life): { s: Life; e: LifeEvent } {
  if (!prev.tabs.length) return { s: prev, e: "none" };
  return { s: { ...prev, tabs: prev.tabs.map(() => prev.active) }, e: "reloaded" };
}
