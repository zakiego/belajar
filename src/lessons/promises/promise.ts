// Real promises, no DOM. The lesson's sandboxes run these and draw what comes back.

export type Outcome = "return" | "throw";
export type ChainOptions = { start: "resolve" | "reject"; a: Outcome; b: Outcome };

// One handler in the chain: did it run, what it got, what it gave back.
export type Hop = { ran: boolean; input: string; output: string; threw: boolean };
export type Settled = { ok: boolean; value: string };
export type ChainResult = { start: Settled; a: Hop; catch: Hop; b: Hop; finally: boolean; end: Settled };

const show = (v: unknown) => (v instanceof Error ? `Error: ${v.message}` : String(v));
const skipped = (): Hop => ({ ran: false, input: "", output: "", threw: false });

// start.then(A).catch(...).then(B).finally(...), the same chain as the code beside the demo.
export async function runChain(o: ChainOptions): Promise<ChainResult> {
  const r: ChainResult = {
    start: o.start === "resolve" ? { ok: true, value: "1" } : { ok: false, value: "Error: start" },
    a: skipped(),
    catch: skipped(),
    b: skipped(),
    finally: false,
    end: { ok: true, value: "" },
  };
  const start: Promise<number> = o.start === "resolve" ? Promise.resolve(1) : Promise.reject(new Error("start"));
  const chain = start
    .then((x) => {
      r.a = { ran: true, input: show(x), output: "", threw: o.a === "throw" };
      if (o.a === "throw") throw new Error("A");
      r.a.output = show(x + 1);
      return x + 1;
    })
    .catch((err: unknown) => {
      r.catch = { ran: true, input: show(err), output: "0", threw: false };
      return 0;
    })
    .then((x) => {
      r.b = { ran: true, input: show(x), output: "", threw: o.b === "throw" };
      if (o.b === "throw") throw new Error("B");
      r.b.output = show(x * 10);
      return x * 10;
    })
    .finally(() => {
      r.finally = true;
    });
  r.end = await chain.then(
    (v) => ({ ok: true, value: show(v) }),
    (e: unknown) => ({ ok: false, value: show(e) }),
  );
  return r;
}

export type Req = { name: string; ms: number; ok: boolean };
export const COMBINATORS = ["all", "race", "allSettled", "any"] as const;
export type Combinator = (typeof COMBINATORS)[number];

// A pretend request: settles after `ms`, with its name or with an error.
export const request = (r: Req) =>
  new Promise<string>((resolve, reject) => {
    setTimeout(() => (r.ok ? resolve(r.name) : reject(new Error(`${r.name} failed`))), r.ms);
  });

export type Combined = { ok: boolean; value: unknown; at: number };

export async function combine(kind: Combinator, ps: Promise<string>[], t0: number): Promise<Combined> {
  const run =
    kind === "all" ? Promise.all(ps) : kind === "race" ? Promise.race(ps) : kind === "allSettled" ? Promise.allSettled(ps) : Promise.any(ps);
  try {
    const value = await run;
    return { ok: true, value, at: performance.now() - t0 };
  } catch (e) {
    return { ok: false, value: e, at: performance.now() - t0 };
  }
}

// How a settled value reads in the console, roughly.
export function format(v: unknown): string[] {
  if (v instanceof AggregateError) return [`AggregateError: [${v.errors.map(format).join(", ")}]`];
  if (v instanceof Error) return [`Error: ${v.message}`];
  if (typeof v === "string") return [JSON.stringify(v)];
  if (Array.isArray(v)) {
    if (v.length && typeof v[0] === "object") {
      return (v as PromiseSettledResult<string>[]).map((s) =>
        s.status === "fulfilled" ? `{ status: "fulfilled", value: ${JSON.stringify(s.value)} }` : `{ status: "rejected", reason: ${format(s.reason)[0]} }`,
      );
    }
    return [`[${v.map((x) => format(x)[0]).join(", ")}]`];
  }
  return [String(v)];
}
