import type { Ctx } from "./runner";

const SVGNS = "http://www.w3.org/2000/svg";
const COLORS = { "": "#8a8f98", token: "#f7f8f8", bad: "#f2777a", ok: "#4cb782" } as const;
export type PacketKind = keyof typeof COLORS;

const setAttrs = (el: Element, attrs: Record<string, string | number>) => {
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
};

// A row of FlowNodes. A packet chip slides between two nodes while an SVG line draws behind it.
export function makeFlow(root: HTMLElement) {
  const flow = root.querySelector<HTMLElement>("[data-flow]")!;
  const node = (n: string) => flow.querySelector<HTMLElement>(`[data-node="${n}"]`)!;
  const nodes = [...flow.querySelectorAll<HTMLElement>("[data-node]")];
  const trail = document.createElementNS(SVGNS, "svg");
  trail.classList.add("trail");
  trail.setAttribute("aria-hidden", "true");
  const base = document.createElementNS(SVGNS, "line");
  base.classList.add("base");
  trail.append(base);
  flow.prepend(trail);

  const tileBox = (n: string) => {
    const t = node(n).querySelector(".node-tile")!.getBoundingClientRect();
    const f = flow.getBoundingClientRect();
    return { x: t.left + t.width / 2 - f.left, y: t.top + t.height / 2 - f.top, h: t.height };
  };
  function layout() {
    const a = tileBox(nodes[0].dataset.node!);
    const b = tileBox(nodes.at(-1)!.dataset.node!);
    trail.style.height = a.h + "px";
    setAttrs(base, { x1: a.x, x2: b.x, y1: a.y, y2: a.y });
  }
  layout();
  new ResizeObserver(layout).observe(flow);

  return {
    node,
    active(names?: string | string[] | null) {
      const list = ([] as string[]).concat(names ?? []);
      nodes.forEach((el) => {
        if (list.includes(el.dataset.node!)) el.dataset.active = el.dataset.node;
        else el.removeAttribute("data-active");
      });
    },
    async move(ctx: Ctx, from: string, to: string, text: string, kind: PacketKind = "") {
      const a = tileBox(from);
      const b = tileBox(to);
      const chip = document.createElement("span");
      chip.className = `packet ${kind}`;
      chip.textContent = text;
      flow.append(chip);
      const line = document.createElementNS(SVGNS, "line");
      line.classList.add("run");
      setAttrs(line, { x1: a.x, x2: b.x, y1: a.y, y2: a.y, stroke: COLORS[kind], pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 });
      trail.append(line);
      const at = (x: number) => `translate(${x}px, 0) translate(-50%, -50%)`;
      const timing = { duration: 1800, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" as const };
      try {
        line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 1, offset: 0.1 }, { strokeDashoffset: 0, offset: 0.9 }, { strokeDashoffset: 0 }], timing);
        await ctx.animate(
          chip,
          [
            { transform: at(a.x), opacity: 0 },
            { transform: at(a.x), opacity: 1, offset: 0.1 },
            { transform: at(b.x), opacity: 1, offset: 0.9 },
            { transform: at(b.x), opacity: 0 },
          ],
          timing,
        );
        const ping = document.createElement("span");
        ping.className = "ping";
        ping.style.color = COLORS[kind];
        node(to).querySelector(".node-tile")!.append(ping);
        const done = (el: Element) => () => el.remove();
        ping
          .animate([{ transform: "scale(1)", opacity: 0.8 }, { transform: "scale(1.3)", opacity: 0 }], { duration: 800, easing: "cubic-bezier(0.23, 1, 0.32, 1)" })
          .finished.then(done(ping), done(ping));
        line.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" }).finished.then(done(line), done(line));
      } catch (e) {
        line.remove();
        throw e;
      } finally {
        chip.remove();
      }
    },
  };
}

export type Flow = ReturnType<typeof makeFlow>;
