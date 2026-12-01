// Real Git objects: the same bytes and the same SHA-1 ids `git hash-object` would print.
// No DOM, so the page and the browser script can both use it.

const enc = new TextEncoder();

// SHA-1, synchronous, over raw bytes. Git still names objects this way by default.
export function sha1Bytes(data: Uint8Array): Uint8Array {
  const len = data.length;
  const total = ((len + 8) >> 6) * 64 + 64;
  const buf = new Uint8Array(total);
  buf.set(data);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor(len / 0x20000000));
  view.setUint32(total - 4, (len * 8) >>> 0);
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Uint32Array(80);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = t;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
  }
  const out = new Uint8Array(20);
  const ov = new DataView(out.buffer);
  h.forEach((v, i) => ov.setUint32(i * 4, v));
  return out;
}

export const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((p) => parseInt(p, 16)));

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

export type ObjectType = "blob" | "tree" | "commit";

// Every object is stored as "<type> <byte length>\0<body>", and its id is the SHA-1 of exactly that.
export function hashObject(type: ObjectType, body: Uint8Array) {
  const header = `${type} ${body.length}`;
  const id = toHex(sha1Bytes(concat([enc.encode(header), new Uint8Array([0]), body])));
  return { id, header, size: body.length };
}

export const objectPath = (id: string) => `.git/objects/${id.slice(0, 2)}/${id.slice(2)}`;
export const short = (id: string) => id.slice(0, 7);

export const blob = (content: string) => hashObject("blob", enc.encode(content));

export type Entry = { name: string; id: string };

// A flat tree: one "100644 <name>\0<20 raw id bytes>" entry per file, sorted by name.
export function tree(files: Entry[]) {
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const body = concat(sorted.map((f) => concat([enc.encode(`100644 ${f.name}`), new Uint8Array([0]), fromHex(f.id)])));
  const { id } = hashObject("tree", body);
  // How `git cat-file -p` prints it
  const lines = sorted.map((f) => `100644 blob ${f.id}\t${f.name}`);
  return { id, lines };
}

export const AUTHOR = "Dewi <dewi@mail.test>";
// 2026-12-02 09:00 in Jakarta
export const BASE_TIME = 1796176800;

export type CommitInput = { tree: string; parents: string[]; message: string; time: number };

export function commit({ tree, parents, message, time }: CommitInput) {
  const lines = [
    `tree ${tree}`,
    ...parents.map((p) => `parent ${p}`),
    `author ${AUTHOR} ${time} +0700`,
    `committer ${AUTHOR} ${time} +0700`,
    "",
    message,
  ];
  const text = lines.join("\n") + "\n";
  const { id } = hashObject("commit", enc.encode(text));
  return { id, lines };
}

// A snapshot of files (name -> content), committed on top of `parents`.
export function snapshot(files: Record<string, string>, parents: string[], message: string, time: number) {
  const blobs = Object.entries(files).map(([name, content]) => ({ name, id: blob(content).id }));
  const t = tree(blobs);
  const c = commit({ tree: t.id, parents, message, time });
  return { blobs, tree: t, commit: c };
}
