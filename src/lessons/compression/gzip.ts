// Real gzip, through the browser's own CompressionStream. No network involved.
import { formatNumber } from "../../kit/lang";

export const hasGzip = typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

export const utf8 = (s: string) => new TextEncoder().encode(s);

async function through(data: string | Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([data]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export const gzip = (data: string | Uint8Array<ArrayBuffer>) => through(data, new CompressionStream("gzip"));
export const gunzip = (data: Uint8Array<ArrayBuffer>) => through(data, new DecompressionStream("gzip"));

export const bytes = (n: number) => `${formatNumber(n)} B`;
export const hex = (b: Uint8Array, n = b.length) =>
  [...b.slice(0, n)].map((x) => x.toString(16).padStart(2, "0")).join(" ");
