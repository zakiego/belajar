// A tiny MMU with 4 KB pages and one-level page tables. No DOM: main.ts draws what these return.

export const PAGE_BITS = 12;
export const PAGE = 1 << PAGE_BITS;
export const MAX_VA = 2 ** 48 - 1;

export type Segment = "code" | "data" | "heap" | "stack";

export type Pte = {
  vpn: number;
  seg: Segment;
  // null means the page isn't in RAM right now
  frame: number | null;
  writable: boolean;
  exec: boolean;
};

export type Pid = "a" | "b";

// Same program, two processes. The page numbers match, the frames don't.
export const TABLES: Record<Pid, Pte[]> = {
  a: [
    { vpn: 0x400, seg: "code", frame: 0x1a2, writable: false, exec: true },
    { vpn: 0x401, seg: "code", frame: 0x1a3, writable: false, exec: true },
    { vpn: 0x403, seg: "data", frame: 0x1f3, writable: true, exec: false },
    { vpn: 0x404, seg: "heap", frame: 0x2b8, writable: true, exec: false },
    { vpn: 0x405, seg: "heap", frame: null, writable: true, exec: false },
    { vpn: 0x7ffff, seg: "stack", frame: 0x0b7, writable: true, exec: false },
  ],
  b: [
    { vpn: 0x400, seg: "code", frame: 0x3c0, writable: false, exec: true },
    { vpn: 0x401, seg: "code", frame: null, writable: false, exec: true },
    { vpn: 0x403, seg: "data", frame: 0x2e5, writable: true, exec: false },
    { vpn: 0x404, seg: "heap", frame: 0x091, writable: true, exec: false },
    { vpn: 0x7ffff, seg: "stack", frame: 0x3c1, writable: true, exec: false },
  ],
};

export const hex = (n: number, pad = 0) => "0x" + n.toString(16).toUpperCase().padStart(pad, "0");
export const perms = (p: Pte) => `r${p.writable ? "w" : "-"}${p.exec ? "x" : "-"}`;

export const vpnOf = (va: number) => Math.floor(va / PAGE);
export const offsetOf = (va: number) => va % PAGE;
export const physical = (frame: number, offset: number) => frame * PAGE + offset;

// "0x403a7c", "403A7C" or "0x0040_3A7C". null when it isn't a hex number a 48-bit address can hold.
export function parseHex(raw: string): number | null {
  const s = raw.trim().replace(/_/g, "").replace(/^0x/i, "");
  if (!s || !/^[0-9a-f]{1,12}$/i.test(s)) return null;
  const n = parseInt(s, 16);
  return n <= MAX_VA ? n : null;
}

export type Access =
  | { kind: "ok"; pte: Pte; pa: number }
  | { kind: "unmapped" }
  | { kind: "not-present"; pte: Pte }
  | { kind: "protection"; pte: Pte };

// What happens when process `pid` reads or writes `va`. A write to a read-only page is refused
// even when the page is on disk: the kernel checks the permission before it loads anything.
export function access(pid: Pid, va: number, write: boolean): Access {
  const pte = TABLES[pid].find((p) => p.vpn === vpnOf(va));
  if (!pte) return { kind: "unmapped" };
  if (write && !pte.writable) return { kind: "protection", pte };
  if (pte.frame === null) return { kind: "not-present", pte };
  return { kind: "ok", pte, pa: physical(pte.frame, offsetOf(va)) };
}

// malloc(64 MB) and then write to the first `mb` of it.
export const BUF_MB = 64;
export const PAGES_PER_MB = (1024 * 1024) / PAGE;
export function touched(mb: number) {
  const pages = mb * PAGES_PER_MB;
  return { pages, rssKb: pages * (PAGE / 1024), vszKb: BUF_MB * 1024, faults: pages };
}
