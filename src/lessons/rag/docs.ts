// The help page every demo reads, plus a toy embedding model that runs in the browser.
// Real models learn hundreds of numbers per text. This one knows about 70 words and gives back 6.

export type Vector = number[];
export type Chunk = { n: number; text: string; answer: string };

export const DIMS = ["returns", "money", "shipping", "battery", "warranty", "support"] as const;
export type Dim = (typeof DIMS)[number];

// One idea per chunk. Demo 1 joins them back into the page, the others use them as is.
export const CHUNKS: Chunk[] = [
  { text: "You can return a bike within 14 days if it has under 50 km on it.", answer: "You have 14 days to return it, as long as it has under 50 km on it" },
  { text: "Refunds go back to your card in 5 business days.", answer: "Refunds reach your card in 5 business days" },
  { text: "We ship to Indonesia and Malaysia. Delivery takes 3 to 7 days.", answer: "Orbit ships to Indonesia and Malaysia, and delivery takes 3 to 7 days" },
  { text: "Shipping is free on orders over $500.", answer: "Shipping is free on orders over $500" },
  { text: "A full charge takes 4 hours and gives about 60 km of range.", answer: "A full charge takes 4 hours and gives about 60 km" },
  { text: "Keep the battery indoors when it's cold, and charge it often.", answer: "Keep the battery indoors in the cold and charge it often" },
  { text: "The frame has a 5 year warranty. The motor and battery have 2 years.", answer: "The frame has 5 years of warranty, and the motor and battery have 2" },
  { text: "Our team answers chat from 9am to 6pm, Monday to Friday.", answer: "Chat support is open 9am to 6pm, Monday to Friday" },
].map((c, i) => ({ n: i + 1, ...c }));

export const DOC = CHUNKS.map((c) => c.text).join(" ");

// What a model with no notes says. Confident, and wrong for this shop.
export const GUESSES: Record<Dim | "none", string> = {
  returns: "You have 30 days to return it, no questions asked",
  money: "Refunds usually take 2 to 3 weeks",
  shipping: "We ship worldwide, and delivery takes about 2 weeks",
  battery: "A full charge takes about 8 hours and gives 100 km",
  warranty: "Every Orbit bike comes with a 1 year warranty",
  support: "Support is open 24/7 by phone",
  none: "Orbit is known for quality, so you're in good hands",
};

// word → how much it says about each dim, in DIMS order. Short keys match whole words only.
const W = (r = 0, m = 0, s = 0, b = 0, w = 0, h = 0): Vector => [r, m, s, b, w, h];
const VOCAB: Record<string, Vector> = {
  return: W(1), returns: W(1), exchange: W(0.9), within: W(0.3), unused: W(0.4), used: W(0.3),
  refund: W(0.5, 1), money: W(0.3, 1), back: W(0.3, 0.3), card: W(0, 0.8), pay: W(0, 0.8), paid: W(0, 0.8),
  business: W(0, 0.3), free: W(0, 0.2, 0.4),
  order: W(0, 0.3, 0.5), day: W(0.3, 0, 0.4), days: W(0.3, 0, 0.4), week: W(0.2, 0, 0.4), weeks: W(0.2, 0, 0.4),
  ship: W(0, 0, 1), deliver: W(0, 0, 1), arriv: W(0, 0.2, 0.6), send: W(0, 0, 0.6), sent: W(0, 0, 0.6), fast: W(0, 0, 0.3),
  indonesia: W(0, 0, 0.8), malaysia: W(0, 0, 0.8), country: W(0, 0, 0.8), countries: W(0, 0, 0.8), abroad: W(0, 0, 0.8), international: W(0, 0, 0.8),
  batter: W(0, 0, 0, 1), charg: W(0, 0, 0, 1), range: W(0, 0, 0, 0.8), km: W(0.2, 0, 0, 0.5), mile: W(0, 0, 0, 0.5), far: W(0, 0, 0, 0.4),
  hour: W(0, 0, 0, 0.4, 0, 0.3), full: W(0, 0, 0, 0.3), last: W(0, 0, 0, 0.4), power: W(0, 0, 0, 0.8),
  cold: W(0, 0, 0, 0.3, 0.6), winter: W(0, 0, 0, 0.3, 0.6), indoor: W(0, 0, 0, 0.3, 0.6), store: W(0, 0, 0, 0.3, 0.4), rain: W(0, 0, 0, 0.4, 0.2),
  warrant: W(0, 0, 0, 0, 1), guarant: W(0, 0, 0, 0, 1), repair: W(0, 0, 0, 0, 0.9), fix: W(0, 0, 0, 0, 0.8), broke: W(0, 0, 0, 0, 0.8),
  break: W(0, 0, 0, 0, 0.8), damag: W(0, 0, 0, 0, 0.8), frame: W(0, 0, 0, 0, 0.6), motor: W(0, 0, 0, 0.2, 0.6), year: W(0, 0, 0, 0, 0.8), years: W(0, 0, 0, 0, 0.8),
  chat: W(0, 0, 0, 0, 0, 1), support: W(0, 0, 0, 0, 0, 1), help: W(0, 0, 0, 0, 0, 0.6), team: W(0, 0, 0, 0, 0, 0.6), contact: W(0, 0, 0, 0, 0, 1),
  call: W(0, 0, 0, 0, 0, 0.8), phone: W(0, 0, 0, 0, 0, 0.8), email: W(0, 0, 0, 0, 0, 0.8), talk: W(0, 0, 0, 0, 0, 0.7), open: W(0, 0, 0, 0, 0, 0.7),
  answer: W(0, 0, 0, 0, 0, 0.5), monday: W(0, 0, 0, 0, 0, 0.7), friday: W(0, 0, 0, 0, 0, 0.7), weekend: W(0, 0, 0, 0, 0, 0.7), weekday: W(0, 0, 0, 0, 0, 0.7),
  am: W(0, 0, 0, 0, 0, 0.6), pm: W(0, 0, 0, 0, 0, 0.6),
};
const KEYS = Object.keys(VOCAB).sort((a, b) => b.length - a.length);

const keyOf = (token: string) => KEYS.find((k) => token === k || (k.length >= 4 && token.startsWith(k)));
const tokens = (text: string) => text.toLowerCase().match(/[a-z]+/g) ?? [];
const known = (text: string) => new Set(tokens(text).map(keyOf).filter((k): k is string => !!k));

// Sum the word vectors, then scale to length 1 so long texts don't win just for being long.
export function embed(text: string): Vector {
  const v = W();
  for (const token of tokens(text)) {
    const key = keyOf(token);
    if (key) VOCAB[key].forEach((x, i) => (v[i] += x));
  }
  const len = Math.hypot(...v);
  return len ? v.map((x) => x / len) : v;
}

export const isEmpty = (v: Vector) => v.every((x) => x === 0);

export function cosine(a: Vector, b: Vector) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  a.forEach((x, i) => {
    dot += x * b[i];
    na += x * x;
    nb += b[i] * b[i];
  });
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export const VECTORS = CHUNKS.map((c) => embed(c.text));

export type Hit = { chunk: Chunk; score: number };

// Score every chunk against the question, best first.
export function rank(q: Vector): Hit[] {
  return CHUNKS.map((chunk, i) => ({ chunk, score: cosine(q, VECTORS[i]) })).sort((a, b) => b.score - a.score || a.chunk.n - b.chunk.n);
}

// Below this a chunk is about something else, so it doesn't go in the prompt.
export const MIN_SCORE = 0.4;

// The chunks that clear MIN_SCORE, best first, at most k.
export const retrieve = (question: string, k: number) => rank(embed(question)).filter((h) => h.score >= MIN_SCORE).slice(0, k);

// Stands in for the model reading its notes: of the retrieved chunks, it answers from the one
// that shares the most words with the question. Ties go to the higher score.
export function pickNote(question: string, hits: Hit[]) {
  const q = known(question);
  const shared = (h: Hit) => [...known(h.chunk.text)].filter((k) => q.has(k)).length;
  return hits.reduce<Hit | null>((best, h) => (!best || shared(h) > shared(best) ? h : best), null);
}

export function topDim(v: Vector): Dim | "none" {
  if (isEmpty(v)) return "none";
  return DIMS[v.indexOf(Math.max(...v))];
}

/* ---------- 2D map ---------- */
// Six dims don't fit on a screen, so each one gets a corner of a hexagon and a vector
// lands where its biggest numbers pull it. Real tools squash hundreds of dims the same way.
export const MAP = { w: 440, h: 250, cx: 220, cy: 125, rx: 150, ry: 88 };
export const ANCHORS = DIMS.map((dim, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 3;
  return { dim, x: MAP.cx + MAP.rx * Math.cos(a), y: MAP.cy + MAP.ry * Math.sin(a), ux: Math.cos(a), uy: Math.sin(a) };
});

export function project(v: Vector, jitter = -1) {
  let x = 0;
  let y = 0;
  let sum = 0;
  v.forEach((value, i) => {
    const w = value * value;
    x += w * ANCHORS[i].x;
    y += w * ANCHORS[i].y;
    sum += w;
  });
  if (!sum) return { x: MAP.cx, y: MAP.cy };
  x /= sum;
  y /= sum;
  if (jitter >= 0) {
    // a small fixed nudge, so two chunks about the same thing don't sit on one spot
    const a = jitter * 2.4;
    x += 26 * Math.cos(a);
    y += 18 * Math.sin(a);
  }
  return { x, y };
}

export const POINTS = VECTORS.map((v, i) => project(v, i));

/* ---------- Chunking ---------- */
export type Piece = { text: string; carried: boolean };
export type Cut = { pieces: Piece[]; text: string; cut: boolean; sentences: number };

// Sentences first. A sentence longer than `size` is split by words. Then sentences are packed
// into chunks up to `size` characters. With overlap, a chunk starts with the last sentence
// of the one before, when it fits.
export function chunk(text: string, size: number, overlap: boolean): Cut[] {
  const units: { text: string; whole: boolean }[] = [];
  for (const s of text.split(/(?<=[.!?]) /)) {
    if (s.length <= size) {
      units.push({ text: s, whole: true });
      continue;
    }
    let cur = "";
    for (const word of s.split(" ")) {
      if (cur && (cur + " " + word).length > size) {
        units.push({ text: cur, whole: false });
        cur = word;
      } else cur = cur ? cur + " " + word : word;
    }
    if (cur) units.push({ text: cur, whole: false });
  }

  const out: Piece[][] = [];
  let current: Piece[] = [];
  const len = (ps: Piece[]) => ps.map((p) => p.text).join(" ").length;
  for (const u of units) {
    const piece = { text: u.text, carried: false };
    if (current.length && len([...current, piece]) > size) {
      out.push(current);
      const last = current.at(-1)!;
      const lastWhole = /[.!?]$/.test(last.text);
      current = overlap && lastWhole && len([last, piece]) <= size ? [{ text: last.text, carried: true }] : [];
    }
    current.push(piece);
  }
  if (current.length) out.push(current);

  return out.map((pieces) => {
    const t = pieces.map((p) => p.text).join(" ");
    return {
      pieces,
      text: t,
      cut: !/[.!?]$/.test(t) || units.some((u) => !u.whole && pieces.some((p) => p.text === u.text)),
      sentences: pieces.filter((p) => /[.!?]$/.test(p.text)).length,
    };
  });
}
