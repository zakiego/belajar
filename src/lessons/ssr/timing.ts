// A small timing model for one page load, and for how fresh a pre-rendered page is. No DOM.

export type Mode = "csr" | "ssr" | "ssg";

// Fixed costs in ms, picked to look like a mid-range phone on 4G.
export const COST = {
  shell: 5, // download a 1 KB HTML shell
  full: 25, // download a 14 KB HTML page with the content in it
  js: 250, // download app.js, 180 KB
  exec: 120, // parse and run app.js (or hydrate)
  serverRender: 30, // render HTML on the server
  clientRender: 20, // render HTML in the browser
} as const;

export type Kind = "net" | "server" | "cpu";
export type Bar = { id: "html" | "js" | "exec" | "api" | "render"; start: number; end: number; kind: Kind; server?: [number, number] };
export type Load = {
  bars: Bar[];
  ttfb: number; // first byte of HTML
  content: number; // the product is on screen
  interactive: number; // clicks do something
  total: number;
};

// rtt: one network round trip. data: how long the database or API takes to answer.
export function load(mode: Mode, rtt: number, data: number): Load {
  const bars: Bar[] = [];
  if (mode === "csr") {
    const html = rtt + COST.shell;
    const js = html + rtt + COST.js;
    const exec = js + COST.exec;
    const api = exec + rtt + data;
    const render = api + COST.clientRender;
    bars.push(
      { id: "html", start: 0, end: html, kind: "net" },
      { id: "js", start: html, end: js, kind: "net" },
      { id: "exec", start: js, end: exec, kind: "cpu" },
      { id: "api", start: exec, end: api, kind: "net", server: [exec + rtt / 2, exec + rtt / 2 + data] },
      { id: "render", start: api, end: render, kind: "cpu" },
    );
    return { bars, ttfb: rtt, content: render, interactive: render, total: render };
  }
  // SSR waits for the data before the first byte. SSG was rendered at build time.
  const work = mode === "ssr" ? data + COST.serverRender : 0;
  const html = rtt + work + COST.full;
  const js = html + rtt + COST.js;
  const exec = js + COST.exec;
  bars.push(
    { id: "html", start: 0, end: html, kind: "net", server: work ? [rtt / 2, rtt / 2 + work] : undefined },
    { id: "js", start: html, end: js, kind: "net" },
    { id: "exec", start: js, end: exec, kind: "cpu" },
  );
  return { bars, ttfb: rtt + work, content: html, interactive: exec, total: exec };
}

/* ---------- Freshness ---------- */

export type Fresh = "ssr" | "ssg" | "isr";
export const PRICE_CHANGE = 20; // minutes after the build, the price drops
export const REVALIDATE = 10; // ISR: a page older than this is re-rendered in the background

// When the HTML a visitor gets at minute t was rendered. Assumes a visitor every minute,
// so ISR re-renders as soon as a page expires. The request that finds it expired still
// gets the old page (stale-while-revalidate), and the next one gets the new page.
export function renderedAt(mode: Fresh, t: number): number {
  if (mode === "ssr") return t;
  if (mode === "ssg") return 0;
  return t <= REVALIDATE ? 0 : (Math.ceil(t / REVALIDATE) - 1) * REVALIDATE;
}

export const isNewPrice = (minute: number) => minute >= PRICE_CHANGE;
