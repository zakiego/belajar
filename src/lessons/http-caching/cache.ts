// A simulated browser cache and server. No network: the rules run right here.

export const CSS_V1 = `body { font: 16px/1.5 system-ui; }
.btn { background: #222; color: #fff; }`;

export const SIZE = "48 KB";

// FNV-1a, 32 bit. Small and stable, enough to name a file after its content.
export function contentHash(text: string, len = 8) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const s = (h >>> 0).toString(16).padStart(8, "0");
  return s.slice(0, len);
}

export const etagOf = (text: string) => `"${contentHash(text, 6)}"`;

export type Directive = "max-age" | "no-cache" | "no-store" | "immutable";

export const HEADER: Record<Directive, string> = {
  "max-age": "max-age=60",
  "no-cache": "no-cache",
  "no-store": "no-store",
  immutable: "max-age=31536000, immutable",
};

export type Outcome = {
  kind: "cache" | "revalidate" | "fetch";
  status: 200 | 304 | null;
  // true when the visitor ends up with the newest file
  current: boolean;
};

// What the browser does when the page asks for app.css again, `age` seconds after the first fetch.
export function decide(d: Directive, age: number, changed: boolean): Outcome {
  if (d === "no-store") return { kind: "fetch", status: 200, current: true };
  const fresh = d === "immutable" || (d === "max-age" && age < 60);
  if (fresh) return { kind: "cache", status: null, current: !changed };
  return { kind: "revalidate", status: changed ? 200 : 304, current: true };
}
