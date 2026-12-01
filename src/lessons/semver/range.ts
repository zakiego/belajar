// A real semver range matcher, following the rules npm uses (node-semver): partial versions,
// x-ranges, ^, ~, hyphen ranges, || and the prerelease rule. No DOM.

export type Id = string | number;
export type Version = { major: number; minor: number; patch: number; pre: Id[] };

const IDS = "[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*";
const NUM = "0|[1-9]\\d*";
const FULL = new RegExp(`^v?(${NUM})\\.(${NUM})\\.(${NUM})(?:-(${IDS}))?(?:\\+${IDS})?$`);
const PART = new RegExp(`^v?(${NUM}|[xX*])(?:\\.(${NUM}|[xX*])(?:\\.(${NUM}|[xX*])(?:-(${IDS}))?(?:\\+${IDS})?)?)?$`);

const preIds = (s?: string): Id[] => (s ? s.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : []);
const V = (major: number, minor: number, patch: number, pre: Id[] = []): Version => ({ major, minor, patch, pre });

export function parse(text: string): Version | null {
  const m = text.trim().match(FULL);
  return m ? V(+m[1], +m[2], +m[3], preIds(m[4])) : null;
}

export const fmt = (v: Version) => `${v.major}.${v.minor}.${v.patch}${v.pre.length ? `-${v.pre.join(".")}` : ""}`;

// Precedence: numbers first, then prerelease. A version without a prerelease sorts after one with it.
export function compare(a: Version, b: Version): number {
  const d = a.major - b.major || a.minor - b.minor || a.patch - b.patch;
  if (d) return Math.sign(d);
  if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number") return Math.sign(x - y);
    if (typeof x === "number") return -1;
    if (typeof y === "number") return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export type Op = ">" | ">=" | "<" | "<=" | "=";
export type Comparator = { op: Op; v: Version };
// One set: every comparator must pass. A range is several sets joined by ||, any one may pass.
export type Range = Comparator[][];

type Partial = { major: number | null; minor: number | null; patch: number | null; pre: Id[] };

function partial(text: string): Partial | null {
  const m = text.match(PART);
  if (!m) return null;
  const n = (s?: string) => (s === undefined || /^[xX*]$/.test(s) ? null : +s);
  const major = n(m[1]);
  const minor = major === null ? null : n(m[2]);
  const patch = minor === null ? null : n(m[3]);
  return { major, minor, patch, pre: patch === null ? [] : preIds(m[4]) };
}

// "-0" is the lowest possible prerelease, so "<2.0.0-0" shuts out every 2.0.0 prerelease too.
const below = (major: number, minor: number, patch: number): Comparator => ({ op: "<", v: V(major, minor, patch, [0]) });
const atLeast = (p: Partial): Comparator => ({ op: ">=", v: V(p.major ?? 0, p.minor ?? 0, p.patch ?? 0, p.pre) });
const NOTHING: Comparator[] = [{ op: "<", v: V(0, 0, 0, [0]) }];

function xRange(op: Op | "", p: Partial): Comparator[] {
  if (p.major === null) return op === "<" || op === ">" ? NOTHING : [];
  if (p.minor !== null && p.patch !== null) return [{ op: op || "=", v: V(p.major, p.minor, p.patch, p.pre) }];
  const next = p.minor === null ? ([p.major + 1, 0, 0] as const) : ([p.major, p.minor + 1, 0] as const);
  switch (op) {
    case ">":
      return [{ op: ">=", v: V(...next) }];
    case ">=":
      return [atLeast(p)];
    case "<":
      return [below(p.major, p.minor ?? 0, 0)];
    case "<=":
      return [below(...next)];
    default:
      return [atLeast(p), below(...next)];
  }
}

function tilde(p: Partial): Comparator[] {
  if (p.major === null) return [];
  if (p.minor === null) return [atLeast(p), below(p.major + 1, 0, 0)];
  return [atLeast(p), below(p.major, p.minor + 1, 0)];
}

function caret(p: Partial): Comparator[] {
  if (p.major === null) return [];
  if (p.major > 0 || p.minor === null) return [atLeast(p), below(p.major + 1, 0, 0)];
  if (p.minor > 0 || p.patch === null) return [atLeast(p), below(0, p.minor + 1, 0)];
  return [atLeast(p), below(0, 0, p.patch + 1)];
}

function hyphen(a: Partial, b: Partial): Comparator[] {
  const low = a.major === null ? [] : [atLeast(a)];
  if (b.major === null) return low;
  if (b.minor === null) return [...low, below(b.major + 1, 0, 0)];
  if (b.patch === null) return [...low, below(b.major, b.minor + 1, 0)];
  return [...low, { op: "<=", v: V(b.major, b.minor, b.patch, b.pre) }];
}

// Turns "^1.4.2 || >=2.1.0 <3" into comparator sets. null when it isn't a valid range.
export function parseRange(text: string): Range | null {
  const sets: Range = [];
  for (const raw of text.split("||")) {
    const part = raw.trim();
    const hy = part.match(/^(\S+)\s+-\s+(\S+)$/);
    if (hy) {
      const a = partial(hy[1]);
      const b = partial(hy[2]);
      if (!a || !b) return null;
      sets.push(hyphen(a, b));
      continue;
    }
    const set: Comparator[] = [];
    const tokens = part.replace(/(<=|>=|<|>|=|\^|~>?)\s+/g, "$1").split(/\s+/).filter(Boolean);
    for (const tok of tokens) {
      const m = tok.match(/^(<=|>=|<|>|=|\^|~>?)?(.+)$/)!;
      const p = partial(m[2]);
      if (!p) return null;
      const op = m[1] ?? "";
      set.push(...(op === "^" ? caret(p) : op.startsWith("~") ? tilde(p) : xRange(op as Op | "", p)));
    }
    sets.push(set);
  }
  return sets;
}

const passes = (v: Version, c: Comparator) => {
  const d = compare(v, c.v);
  return c.op === "=" ? d === 0 : c.op === ">" ? d > 0 : c.op === ">=" ? d >= 0 : c.op === "<" ? d < 0 : d <= 0;
};

const sameTuple = (a: Version, b: Version) => a.major === b.major && a.minor === b.minor && a.patch === b.patch;

export const showComparator = (c: Comparator) => {
  // Hide the "-0" helper: "<2.0.0-0" reads as "<2.0.0"
  const v = c.v.pre.length === 1 && c.v.pre[0] === 0 ? { ...c.v, pre: [] } : c.v;
  return `${c.op === "=" ? "" : c.op}${fmt(v)}`;
};
export const showRange = (r: Range) => r.map((set) => (set.length ? set.map(showComparator).join(" ") : "*")).join(" || ");

export type Verdict = { ok: true } | { ok: false; failed: Comparator | null };

// Why a version is in or out. failed: null means it's a prerelease nobody opted into.
export function check(v: Version, range: Range): Verdict {
  let first: Verdict | null = null;
  for (const set of range) {
    const bad = set.find((c) => !passes(v, c));
    if (bad) {
      first ??= { ok: false, failed: bad };
      continue;
    }
    // A prerelease only matches when a comparator in the same set names the same x.y.z with a prerelease
    if (v.pre.length && !set.some((c) => c.v.pre.length && sameTuple(c.v, v))) {
      first ??= { ok: false, failed: null };
      continue;
    }
    return { ok: true };
  }
  return first ?? { ok: false, failed: null };
}

export function maxSatisfying(versions: string[], range: Range) {
  const ok = versions.map((s) => parse(s)!).filter((v) => check(v, range).ok);
  return ok.sort(compare).at(-1) ?? null;
}

export const PACKAGES = {
  "tiny-date": ["1.3.9", "1.4.0", "1.4.2", "1.4.3", "1.5.0", "1.9.1", "2.0.0-rc.1", "2.0.0", "2.1.0"],
  "zero-lib": ["0.2.0", "0.2.5", "0.3.0", "0.3.1", "0.3.4", "0.4.0-beta.1", "0.4.0", "1.0.0"],
};
export type Pkg = keyof typeof PACKAGES;
