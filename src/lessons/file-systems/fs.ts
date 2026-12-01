// A toy file system: a disk of numbered blocks, inodes, and directories that map names to inode numbers.
// No DOM here, so every result the lesson shows comes from these functions.

/* ---------- 01 Save a file ---------- */

// Toy block size, so a short note spans a few blocks. Real file systems mostly use 4 KB.
export const BLOCK = 16;
export const SAVE_DISK = 24;
// Blocks other files already hold before the visitor saves.
export const SAVE_USED = [0, 1, 2, 4, 5, 8, 9, 10, 13, 17];
export const NEW_INODE = 43;
export const NEW_NAME = "draft.txt";

const enc = new TextEncoder();
const dec = new TextDecoder();

export const bytesOf = (text: string) => enc.encode(text);

// The lowest free blocks, one per BLOCK bytes. That's how the save demo picks them.
export function pickBlocks(size: number, used = SAVE_USED, total = SAVE_DISK) {
  const need = Math.ceil(size / BLOCK);
  const out: number[] = [];
  for (let b = 0; b < total && out.length < need; b++) if (!used.includes(b)) out.push(b);
  return out;
}

// What each picked block holds: the text it decodes to and how many bytes are left unused.
export function chunks(text: string) {
  const bytes = bytesOf(text);
  const out: { text: string; used: number; slack: number }[] = [];
  for (let i = 0; i < bytes.length; i += BLOCK) {
    const part = bytes.slice(i, i + BLOCK);
    out.push({ text: dec.decode(part), used: part.length, slack: BLOCK - part.length });
  }
  return out;
}

/* ---------- 02 Directories are tables ---------- */

export type Inode = {
  num: number;
  dir: boolean;
  size: number;
  owner: string;
  mode: string;
  blocks: number[] | { from: number; count: number };
  // Only for directories: name to inode number, in the order they're stored.
  entries?: [string, number][];
};

const dir = (num: number, owner: string, block: number, entries: [string, number][]): Inode => ({
  num,
  dir: true,
  size: 4096,
  owner,
  mode: "drwxr-xr-x",
  blocks: [block],
  entries,
});
const file = (num: number, owner: string, size: number, blocks: Inode["blocks"], mode = "-rw-r--r--"): Inode => ({
  num,
  dir: false,
  size,
  owner,
  mode,
  blocks,
});

export const ROOT = 2;
export const CWD = 21;
export const CWD_PATH = "/home/ana";

export const INODES: Record<number, Inode> = {
  2: dir(2, "root", 600, [[".", 2], ["..", 2], ["home", 11], ["etc", 12], ["tmp", 13]]),
  11: dir(11, "root", 611, [[".", 11], ["..", 2], ["ana", 21], ["budi", 22]]),
  12: dir(12, "root", 612, [[".", 12], ["..", 2], ["hosts", 31], ["passwd", 32]]),
  13: dir(13, "root", 613, [[".", 13], ["..", 2]]),
  21: dir(21, "ana", 721, [[".", 21], ["..", 11], ["notes.txt", 40], ["todo.txt", 41]]),
  22: dir(22, "budi", 722, [[".", 22], ["..", 11], ["shared.txt", 40], ["photo.jpg", 42]]),
  31: file(31, "root", 220, [905]),
  32: file(32, "root", 1842, [906]),
  40: file(40, "ana", 5320, [1204, 1205]),
  41: file(41, "ana", 96, [1388]),
  42: file(42, "budi", 2348810, { from: 9120, count: 574 }),
};

// How many directory rows point at an inode. For a directory that's its row in the parent,
// its own "." and one ".." per subdirectory, which is why an empty directory has 2.
export function linkCount(num: number) {
  let n = 0;
  for (const ino of Object.values(INODES)) for (const [, to] of ino.entries ?? []) if (to === num) n++;
  return n;
}

// Every full path whose last row points at `num`, skipping "." and "..".
export function namesOf(num: number) {
  const out: string[] = [];
  const walk = (at: number, path: string) => {
    for (const [name, to] of INODES[at].entries ?? []) {
      if (name === "." || name === "..") continue;
      const p = `${path === "/" ? "" : path}/${name}`;
      if (to === num) out.push(p);
      if (INODES[to].dir) walk(to, p);
    }
  };
  walk(ROOT, "/");
  return out;
}

export type Hop = { dir: number; name: string; found: number | null };
export type Resolved = {
  start: number;
  hops: Hop[];
  // The inode the walk ends on, or null when it failed.
  inode: number | null;
  // `at` is the name that failed: missing for ENOENT, not a directory for ENOTDIR.
  error: null | { code: "ENOENT" | "ENOTDIR"; at: string };
};

// Path resolution the way the kernel does it: one component at a time, each one a lookup in a directory table.
export function resolve(path: string): Resolved {
  const start = path.startsWith("/") ? ROOT : CWD;
  const parts = path.split("/").filter(Boolean);
  const hops: Hop[] = [];
  let cur = start;
  for (const name of parts) {
    const ino = INODES[cur];
    if (!ino.dir) return { start, hops, inode: null, error: { code: "ENOTDIR", at: hops.at(-1)!.name } };
    const row = ino.entries!.find(([n]) => n === name);
    hops.push({ dir: cur, name, found: row ? row[1] : null });
    if (!row) return { start, hops, inode: null, error: { code: "ENOENT", at: name } };
    cur = row[1];
  }
  // A trailing slash asks for a directory, so "notes.txt/" fails too.
  if (path.endsWith("/") && hops.length && !INODES[cur].dir) {
    return { start, hops, inode: null, error: { code: "ENOTDIR", at: hops.at(-1)!.name } };
  }
  return { start, hops, inode: cur, error: null };
}

// The path of a directory inode, for table headings.
export function pathOf(num: number): string {
  if (num === ROOT) return "/";
  const names = namesOf(num);
  return names[0] ?? "?";
}

/* ---------- 03 Fragmentation ---------- */

export const FRAG_DISK = 32;
export const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export type Letter = (typeof LETTERS)[number];
export type Disk = (Letter | null)[];

export const emptyDisk = (): Disk => Array(FRAG_DISK).fill(null);

// Runs of consecutive block numbers, like [[3,4,5],[9,10]].
export function runsOf(blocks: number[]) {
  const sorted = [...blocks].sort((a, b) => a - b);
  const out: number[][] = [];
  for (const b of sorted) {
    const last = out.at(-1);
    if (last && last.at(-1) === b - 1) last.push(b);
    else out.push([b]);
  }
  return out;
}

export const blocksOf = (disk: Disk, f: Letter) => disk.flatMap((x, i) => (x === f ? [i] : []));
export const freeBlocks = (disk: Disk) => disk.flatMap((x, i) => (x === null ? [i] : []));
export const largestFreeRun = (disk: Disk) => Math.max(0, ...runsOf(freeBlocks(disk)).map((r) => r.length));

export type Alloc = { kind: "fit" | "split"; blocks: number[] } | { kind: "nospace"; blocks: [] };

// First fit: the first run of free blocks that holds the whole file. With none, take the lowest free
// blocks and split the file into pieces. With too few free blocks at all, ENOSPC.
export function allocate(disk: Disk, n: number): Alloc {
  const free = freeBlocks(disk);
  if (free.length < n) return { kind: "nospace", blocks: [] };
  const run = runsOf(free).find((r) => r.length >= n);
  if (run) return { kind: "fit", blocks: run.slice(0, n) };
  return { kind: "split", blocks: free.slice(0, n) };
}

// Rewrites every file in one run, in the order they start on the disk. Returns the new disk and how many blocks moved.
export function defragment(disk: Disk) {
  const order: Letter[] = [];
  for (const x of disk) if (x && !order.includes(x)) order.push(x);
  const out = emptyDisk();
  let at = 0;
  for (const f of order) for (let k = 0; k < blocksOf(disk, f).length; k++) out[at++] = f;
  const moved = out.filter((x, i) => x !== null && disk[i] !== x).length;
  return { disk: out, moved };
}

export const isCompact = (disk: Disk) => defragment(disk).moved === 0;
