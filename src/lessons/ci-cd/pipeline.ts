// The code under test and the tests themselves. They really run, right here in the page.

export type Change = "docs" | "refactor" | "bug";

const original = (cents: number) => cents + Math.round(cents * 0.11);

// total() after each change. Docs leave the code alone.
export const IMPL: Record<Change, (cents: number) => number> = {
  docs: original,
  refactor: (cents) => Math.round(cents * 1.11),
  bug: (cents) => cents + Math.floor(cents * 0.11),
};

export const DIFF: Record<Change, { file: string; minus: string; plus: string }> = {
  docs: { file: "README.md", minus: "Prices include tax.", plus: "Prices include 11% tax." },
  refactor: { file: "price.js", minus: "return cents + Math.round(cents * 0.11);", plus: "return Math.round(cents * 1.11);" },
  bug: { file: "price.js", minus: "return cents + Math.round(cents * 0.11);", plus: "return cents + Math.floor(cents * 0.11);" },
};

export type TestKey = "t1" | "t2" | "t3";
export const TESTS: { key: TestKey; input: number; want: number }[] = [
  { key: "t1", input: 10000, want: 11100 },
  { key: "t2", input: 1050, want: 1166 },
  { key: "t3", input: 0, want: 0 },
];

export function runTests(change: Change) {
  return TESTS.map((t) => {
    const got = IMPL[change](t.input);
    return { ...t, got, ok: got === t.want };
  });
}

// A stand-in commit id for each push: 7 hex digits, stable for the same input.
export function shortSha(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

export type StageKey = "checkout" | "install" | "test" | "build" | "deploy";
export type StageState = "idle" | "run" | "ok" | "fail" | "skip";

// Each stage's command and how long it takes on a real runner, in seconds.
export const STAGES: { key: StageKey; cmd: string; secs: number }[] = [
  { key: "checkout", cmd: "actions/checkout", secs: 2 },
  { key: "install", cmd: "npm ci", secs: 14 },
  { key: "test", cmd: "npm test", secs: 9 },
  { key: "build", cmd: "npm run build", secs: 11 },
  { key: "deploy", cmd: "./deploy.sh", secs: 6 },
];
