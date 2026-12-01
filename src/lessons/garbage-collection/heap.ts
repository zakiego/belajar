// A tiny heap model: objects are ids, references are edges. No DOM, so the rules stay testable.

export type Ref = { id: string; from: string; to: string };

export type Reach = {
  // ids in the order a breadth-first mark visits them, roots first
  order: string[];
  // for every reachable id, the chain of ids from a root down to it
  path: Map<string, string[]>;
};

// The mark phase: start at the roots and follow every reference once.
export function reach(roots: string[], refs: Ref[]): Reach {
  const path = new Map<string, string[]>();
  const order: string[] = [];
  const queue = [...roots];
  for (const r of roots) path.set(r, [r]);
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const ref of refs) {
      if (ref.from !== id || path.has(ref.to)) continue;
      path.set(ref.to, [...path.get(id)!, ref.to]);
      queue.push(ref.to);
    }
  }
  return { order, path };
}

// What plain reference counting looks at: how many references point at an object.
export const refsInto = (refs: Ref[], id: string) => refs.filter((r) => r.to === id);

/* ---------- The panel leak ---------- */

export type Mode = "remove" | "forget" | "cache";
export type Panel = { n: number; mode: Mode };

export const panelId = (n: number) => `panel#${n}`;
export const handlerId = (n: number) => `onScroll#${n}`;

// Every closed panel, wired the way its close() left it.
export function leakRefs(panels: Panel[]): Ref[] {
  const refs: Ref[] = [
    { id: "listeners", from: "window", to: "listeners" },
    { id: "cache", from: "window", to: "cache" },
  ];
  for (const p of panels) {
    // the arrow function closes over panel, so the handler keeps it alive
    refs.push({ id: `closure${p.n}`, from: handlerId(p.n), to: panelId(p.n) });
    if (p.mode === "forget") refs.push({ id: `listen${p.n}`, from: "listeners", to: handlerId(p.n) });
    if (p.mode === "cache") refs.push({ id: `cached${p.n}`, from: "cache", to: panelId(p.n) });
  }
  return refs;
}
