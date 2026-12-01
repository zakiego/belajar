// IEEE 754 double precision, read straight from the bits JavaScript stores. No DOM.
// Exact values use BigInt, so nothing here is rounded unless it says so.

export type Kind = "normal" | "subnormal" | "zero" | "infinity" | "nan";

export type Parts = {
  bits: string; // 64 chars: 1 sign, 11 exponent, 52 mantissa
  sign: 0 | 1;
  expBits: number; // the raw 11-bit field, 0 to 2047
  frac: bigint; // the raw 52-bit field
  kind: Kind;
};

export function parts(x: number): Parts {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const raw = view.getBigUint64(0);
  const bits = raw.toString(2).padStart(64, "0");
  const sign = Number(raw >> 63n) as 0 | 1;
  const expBits = Number((raw >> 52n) & 0x7ffn);
  const frac = raw & ((1n << 52n) - 1n);
  const kind: Kind =
    expBits === 2047 ? (frac ? "nan" : "infinity") : expBits === 0 ? (frac ? "subnormal" : "zero") : "normal";
  return { bits, sign, expBits, frac, kind };
}

// A finite double as an exact integer times a power of two: value = m × 2^e (m keeps the sign).
export type Exact = { m: bigint; e: number };

export function exact(x: number): Exact {
  const p = parts(x);
  const m = p.kind === "subnormal" || p.kind === "zero" ? p.frac : p.frac | (1n << 52n);
  const e = p.kind === "subnormal" || p.kind === "zero" ? -1074 : p.expBits - 1075;
  return { m: p.sign ? -m : m, e };
}

export function addExact(a: Exact, b: Exact): Exact {
  const e = Math.min(a.e, b.e);
  return { m: (a.m << BigInt(a.e - e)) + (b.m << BigInt(b.e - e)), e };
}

export function subExact(a: Exact, b: Exact): Exact {
  return addExact(a, { m: -b.m, e: b.e });
}

// m × 2^e written out in full. Every power of two has a finite decimal, so this always ends.
export function toDecimal({ m, e }: Exact): string {
  const neg = m < 0n;
  const abs = neg ? -m : m;
  let out: string;
  if (e >= 0) out = (abs << BigInt(e)).toString();
  else {
    const k = -e;
    const digits = (abs * 5n ** BigInt(k)).toString().padStart(k + 1, "0");
    const int = digits.slice(0, -k);
    const fracPart = digits.slice(-k).replace(/0+$/, "");
    out = fracPart ? `${int}.${fracPart}` : int;
  }
  return neg && out !== "0" ? `-${out}` : out;
}

// A decimal the visitor typed, as an exact fraction n / 10^scale. null if it isn't a plain decimal.
export function parseDecimal(text: string): { n: bigint; scale: number } | null {
  const m = text.trim().match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
  if (!m || (!m[2] && !m[3])) return null;
  const digits = (m[2] || "") + (m[3] || "");
  let n = BigInt(digits || "0");
  let scale = (m[3] || "").length - Number(m[4] || 0);
  if (scale < 0) {
    n *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { n: m[1] === "-" ? -n : n, scale };
}

// stored − typed, both exact, as a short scientific string like "5.55e-18". "0" when they match.
export function errorOf(x: number, typed: { n: bigint; scale: number }): string {
  const s = exact(x);
  // Bring both to a common denominator 2^a × 10^b by scaling to 10^k with k = max(scale, -e).
  const k = Math.max(typed.scale, s.e < 0 ? -s.e : 0);
  const stored = s.e >= 0 ? (s.m << BigInt(s.e)) * 10n ** BigInt(k) : s.m * 5n ** BigInt(-s.e) * 10n ** BigInt(k + s.e);
  const want = typed.n * 10n ** BigInt(k - typed.scale);
  const diff = stored - want;
  if (diff === 0n) return "0";
  const neg = diff < 0n;
  const d = (neg ? -diff : diff).toString();
  const exp = d.length - 1 - k;
  const mant = d.length > 1 ? `${d[0]}.${d.slice(1, 3)}` : d;
  const sci = `${neg ? "-" : ""}${mant}e${exp}`;
  return exp >= -4 && exp <= 15 ? String(Number(sci)) : sci;
}

// The gap from x to the next double up (one ULP).
export function ulp(x: number): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(x));
  view.setBigUint64(0, view.getBigUint64(0) + 1n);
  return view.getFloat64(0) - Math.abs(x);
}

// The next double after x, toward +Infinity (x positive and finite).
export function nextUp(x: number): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  view.setBigUint64(0, view.getBigUint64(0) + 1n);
  return view.getFloat64(0);
}

// Binary digits of a fraction 0 < f < 1 by repeated doubling, on exact decimal tenths.
// Each row: the value doubled (in tenths), and the bit it gives.
export function doubling(tenths: number, rows: number) {
  const out: { before: number; after: number; bit: 0 | 1 }[] = [];
  let f = tenths;
  for (let i = 0; i < rows; i++) {
    const d = f * 2;
    const bit = d >= 10 ? 1 : 0;
    out.push({ before: f, after: d, bit });
    f = d % 10;
  }
  return out;
}
