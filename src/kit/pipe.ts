import { svg, type IconName } from "./icons";
import { formatNumber } from "./lang";
import type { Ctx } from "./runner";

export type PipeNode =
  | { k: string; v: string; cls?: string }
  | { op: string; icon: IconName; dur: number; color: string; count?: boolean };

const ARROW_MS = 650;

// input → operation → output. Boxes rise in, arrows draw, the operation's ring fills over `dur`.
// Returns the HTML, when the whole thing ends, and when each node starts (all in ms).
export function pipe(nodes: PipeNode[], start = 0) {
  let d = start;
  const html: string[] = [];
  const at: number[] = [];
  nodes.forEach((n, k) => {
    if (k) {
      html.push(`<svg class="pipe-arrow" viewBox="0 0 26 12" style="--d:${d}ms" aria-hidden="true"><path d="M1 6H24" pathLength="1"/><path d="M19.5 1.5 24.5 6 19.5 10.5" pathLength="1"/></svg>`);
      d += ARROW_MS;
    }
    at.push(d);
    if ("op" in n) {
      html.push(
        `<div class="pipe-op" style="--d:${d}ms;--dur:${n.dur}ms;--op:${n.color}"><span class="op-ring"><svg viewBox="0 0 46 46" aria-hidden="true"><circle class="track" cx="23" cy="23" r="21"/><circle class="arc" cx="23" cy="23" r="21" pathLength="1"/></svg>${svg(n.icon)}</span><span class="op-label"${n.count ? " data-count" : ""}>${n.op}</span></div>`,
      );
      d += 300 + n.dur;
    } else {
      html.push(`<div class="pipe-box" style="--d:${d}ms"><span class="k">${n.k}</span><span class="v ${n.cls ?? ""}">${n.v}</span></div>`);
      d += 450;
    }
  });
  return { html: `<div class="pipe">${html.join("")}</div>`, end: d, at };
}

// Counts the op label up to `total` while its ring fills.
export async function countUp(ctx: Ctx, scope: HTMLElement, startAt: number, dur: number, total: number, unit: string) {
  const el = scope.querySelector("[data-count]");
  if (!el) return;
  await ctx.wait(startAt + 300);
  const ticks = 16;
  for (let k = 1; k <= ticks; k++) {
    await ctx.wait(dur / ticks);
    el.textContent = `${formatNumber(Math.round((total * k) / ticks))} ${unit}`;
  }
}
