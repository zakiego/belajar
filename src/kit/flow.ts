import type { Ctx } from "./runner";

const SVGNS = "http://www.w3.org/2000/svg";
export type PacketKind = "" | "token" | "bad" | "ok";

const setAttrs = (el: Element, attrs: Record<string, string | number>) => {
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
};

// A row of FlowNodes joined by one hairline. A packet chip slides along it between two nodes.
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
      const at = (x: number) => `translate(${x}px, 0) translate(-50%, -50%)`;
      // Sine-like ease-in-out: about 1.6x average speed at its peak (the old curve hit about 3x), so the chip stays readable mid-way.
      const timing = { duration: 2400, easing: "cubic-bezier(0.37, 0, 0.63, 1)", fill: "forwards" as const };
      try {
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
      } finally {
        chip.remove();
      }
    },
  };
}

export type Flow = ReturnType<typeof makeFlow>;
