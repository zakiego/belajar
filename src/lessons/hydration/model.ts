// Timing and size model for hydration. No DOM: main.ts renders and runs what these return.

export type Device = "laptop" | "phone" | "slow";

// A 1.6 Mbps connection moves 1 KB in about 5 ms.
export const NET_MS_PER_KB = 5;
// Parse, run and hydrate, per KB of JavaScript. A cheap phone is several times slower than a laptop.
export const CPU_MS_PER_KB: Record<Device, number> = { laptop: 0.6, phone: 2, slow: 4.5 };
export const HTML_MS = 300; // the server's HTML arrives and paints

export type Phases = { html: number; download: number; run: number; total: number };

// When each phase ends, in ms after the request.
export function phases(kb: number, device: Device): Phases {
  const download = HTML_MS + kb * NET_MS_PER_KB;
  const run = download + kb * CPU_MS_PER_KB[device];
  return { html: HTML_MS, download, run, total: run };
}

export type Phase = "waiting" | "download" | "run" | "ready";
export function phaseAt(p: Phases, t: number): Phase {
  if (t < p.html) return "waiting";
  if (t < p.download) return "download";
  if (t < p.run) return "run";
  return "ready";
}

/* ---------- Islands ---------- */

export type Part = { id: string; kb: number; interactive: boolean };

// The JS each part of a product page needs once it's hydrated, in KB.
export const RUNTIME_KB = 45;
export const PARTS: Part[] = [
  { id: "header", kb: 12, interactive: false },
  { id: "gallery", kb: 25, interactive: true },
  { id: "article", kb: 30, interactive: false },
  { id: "cart", kb: 8, interactive: true },
  { id: "reviews", kb: 40, interactive: false },
  { id: "footer", kb: 6, interactive: false },
];

export type Strategy = "full" | "islands";

// Full hydration ships and runs every component. Islands ship only the interactive ones.
export function shipped(strategy: Strategy, on: Set<string>) {
  const parts = strategy === "full" ? PARTS : PARTS.filter((p) => on.has(p.id));
  const kb = parts.reduce((s, p) => s + p.kb, 0) + (parts.length ? RUNTIME_KB : 0);
  return { parts: parts.map((p) => p.id), kb };
}

// Time until the page responds, on a mid-range phone, after the HTML has painted.
export const ttiMs = (kb: number, device: Device = "phone") => kb * (NET_MS_PER_KB + CPU_MS_PER_KB[device]);
