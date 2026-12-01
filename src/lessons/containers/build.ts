// A model of the image build cache. No DOM, no Docker: the same rule, run right here.
// A step's cache key chains its parent's key, its instruction and, for COPY, the bytes it copies.
// Change anything and that step misses, and so does every step after it.

// FNV-1a, 32 bit. Stands in for the sha256 digests BuildKit really uses.
export function fnv(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export type FileName = "package.json" | "package-lock.json" | "server.js";
export type Files = Record<FileName, string>;

export const FILES: Files = {
  "package.json": '{ "dependencies": { "express": "^5.3.0" } }',
  "package-lock.json": '{ "lockfileVersion": 3, "packages": { "node_modules/express": { "version": "5.3.0" } } }',
  "server.js": 'app.get("/", (req, res) => res.send("shop"));',
};

export type Change = "none" | "code" | "deps";

// The files after the visitor's change.
export function changed(change: Change): Files {
  if (change === "code") return { ...FILES, "server.js": 'app.get("/", (req, res) => res.send("shop, open 9 to 5"));' };
  if (change === "deps")
    return {
      ...FILES,
      "package.json": '{ "dependencies": { "express": "^5.3.0", "zod": "^4.6.7" } }',
      "package-lock.json": '{ "lockfileVersion": 3, "packages": { "node_modules/express": { "version": "5.3.0" }, "node_modules/zod": { "version": "4.6.7" } } }',
    };
  return FILES;
}

export type Instruction = { text: string; copies?: FileName[]; secs: number };

const ALL: FileName[] = ["package.json", "package-lock.json", "server.js"];

export const ORDERS: Record<"deps" | "copy", Instruction[]> = {
  // Dependencies first: editing code only invalidates the last COPY
  deps: [
    { text: "FROM node:24-slim", secs: 0 },
    { text: "WORKDIR /app", secs: 0.1 },
    { text: "COPY package*.json ./", copies: ["package.json", "package-lock.json"], secs: 0.2 },
    { text: "RUN npm ci", secs: 38 },
    { text: "COPY . .", copies: ALL, secs: 0.4 },
  ],
  // Everything first: any edit invalidates npm ci too
  copy: [
    { text: "FROM node:24-slim", secs: 0 },
    { text: "WORKDIR /app", secs: 0.1 },
    { text: "COPY . .", copies: ALL, secs: 0.4 },
    { text: "RUN npm ci", secs: 38 },
  ],
};

export type BuiltStep = Instruction & { key: string; cached: boolean };

const keys = (steps: Instruction[], files: Files) => {
  let parent = "";
  return steps.map((s) => {
    const sums = s.copies ? s.copies.map((f) => `${f}:${fnv(files[f])}`).join(",") : "";
    parent = fnv(`${parent}|${s.text}|${sums}`);
    return parent;
  });
};

// Builds `steps` against a cache filled by the last build of the same Dockerfile with the original files.
export function build(steps: Instruction[], files: Files) {
  const cache = new Set(keys(steps, FILES));
  const out: BuiltStep[] = keys(steps, files).map((key, i) => ({ ...steps[i], key, cached: cache.has(key) }));
  const secs = out.reduce((n, s) => n + (s.cached ? 0 : s.secs), 0);
  return { steps: out, secs };
}
