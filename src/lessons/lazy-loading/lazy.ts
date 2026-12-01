// Pure logic for the lazy loading lesson: which images load, and how a bundler splits chunks. No DOM.

/* ---------- 01 An article with 8 photos ---------- */

export const PHOTO_KB = 120;
export const PHOTOS = 8;
export const TILE = 44; // tile height in the diagram, px
export const GAP = 8;
export const VIEW = 2 * (TILE + GAP); // the viewport shows two photos
export const MARGIN = TILE + GAP; // the browser starts loading one photo ahead

export const tileTop = (i: number) => i * (TILE + GAP);

// Photos that touch the viewport plus its margin, at a given scroll offset.
export function inZone(scroll: number): number[] {
  const top = scroll - MARGIN;
  const bottom = scroll + VIEW + MARGIN;
  return Array.from({ length: PHOTOS }, (_, i) => i).filter((i) => tileTop(i) < bottom && tileTop(i) + TILE > top);
}

/* ---------- 02 IntersectionObserver sandbox ---------- */

export const SANDBOX_KB = [84, 120, 96, 140, 72, 110, 130, 88, 102, 150, 76, 118];
export const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/* ---------- 03 Code splitting ---------- */

export type ModuleId = "main" | "router" | "ui" | "chart" | "scale" | "editor" | "markdown" | "report" | "pdf";
export type Feature = "chart" | "editor" | "report";
export const FEATURES: Feature[] = ["chart", "editor", "report"];

export const SIZE: Record<ModuleId, number> = {
  main: 24,
  router: 8,
  ui: 30,
  chart: 90,
  scale: 40,
  editor: 120,
  markdown: 45,
  report: 35,
  pdf: 160,
};

// Static imports inside each module. main imports the features too, statically or with import().
const DEPS: Record<ModuleId, ModuleId[]> = {
  main: ["router", "ui"],
  router: [],
  ui: [],
  chart: ["scale"],
  scale: [],
  editor: ["markdown"],
  markdown: [],
  report: ["scale", "pdf"],
  pdf: [],
};

function closure(from: ModuleId[], seen = new Set<ModuleId>()): Set<ModuleId> {
  for (const m of from) {
    if (seen.has(m)) continue;
    seen.add(m);
    closure(DEPS[m], seen);
  }
  return seen;
}

export type Chunk = { name: string; modules: ModuleId[]; kb: number; for: Feature[] };
export type Split = { initial: Chunk; lazy: Chunk[]; total: number };

// Like Rollup and Vite: everything reachable by static imports from main goes in the first chunk.
// Each import() starts a new chunk. A module two lazy chunks share goes in a shared chunk.
export function split(lazy: Set<Feature>): Split {
  const eager = FEATURES.filter((f) => !lazy.has(f));
  const initialSet = closure(["main", ...eager]);
  const owners = new Map<ModuleId, Feature[]>();
  for (const f of FEATURES.filter((f) => lazy.has(f))) {
    for (const m of closure([f])) {
      if (initialSet.has(m)) continue;
      owners.set(m, [...(owners.get(m) ?? []), f]);
    }
  }
  const groups = new Map<string, Chunk>();
  for (const [m, fs] of owners) {
    const key = fs.join("+");
    const name = fs.length === 1 ? fs[0] : `shared-${m}`;
    const c = groups.get(key) ?? { name, modules: [], kb: 0, for: fs };
    c.modules.push(m);
    c.kb += SIZE[m];
    groups.set(key, c);
  }
  const initialMods = [...initialSet];
  const initial: Chunk = { name: "index", modules: initialMods, kb: sum(initialMods.map((m) => SIZE[m])), for: [] };
  const lazyChunks = [...groups.values()];
  return { initial, lazy: lazyChunks, total: initial.kb + sum(lazyChunks.map((c) => c.kb)) };
}

// The chunks a click on a feature still has to download.
export const needed = (s: Split, f: Feature, loaded: Set<string>) => s.lazy.filter((c) => c.for.includes(f) && !loaded.has(c.name));

export const NET_MS_PER_KB = 5; // about 1.6 Mbps
