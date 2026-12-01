// Real BFS and DFS, recorded step by step, on a small graph and on a grid. No DOM here.

export type Algo = "bfs" | "dfs";

export const NODES = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export type Node = (typeof NODES)[number];

// Where each node sits in the 440 × 200 drawing.
export const POS: Record<Node, [number, number]> = {
  A: [30, 100],
  B: [130, 40],
  C: [130, 160],
  D: [230, 40],
  E: [230, 160],
  F: [330, 40],
  G: [330, 160],
  H: [410, 100],
};

export const EDGES: [Node, Node][] = [
  ["A", "B"], ["A", "C"], ["B", "D"], ["B", "E"], ["C", "E"],
  ["D", "F"], ["E", "G"], ["F", "H"], ["G", "H"],
];

// Neighbors in alphabetical order, so both searches break ties the same way.
export const ADJ = Object.fromEntries(
  NODES.map((n) => [n, EDGES.flatMap(([a, b]) => (a === n ? [b] : b === n ? [a] : [])).sort()]),
) as Record<Node, Node[]>;

export type Visit = {
  node: Node;
  parent: Node | null;
  // nodes popped and dropped because they were already visited, just before this visit
  skipped: Node[];
  // the queue (front first) or stack (bottom first) right after this visit
  frontier: Node[];
  visited: Node[];
};

export function traverse(algo: Algo, start: Node = "A") {
  const visits: Visit[] = [];
  const visited: Node[] = [];
  if (algo === "bfs") {
    // mark on enqueue, so each node joins the queue once
    const queue: [Node, Node | null][] = [[start, null]];
    const seen = new Set<Node>([start]);
    for (let head = 0; head < queue.length; head++) {
      const [node, parent] = queue[head];
      visited.push(node);
      for (const next of ADJ[node]) {
        if (seen.has(next)) continue;
        seen.add(next);
        queue.push([next, node]);
      }
      visits.push({ node, parent, skipped: [], frontier: queue.slice(head + 1).map(([n]) => n), visited: [...visited] });
    }
    return { visits, leftover: [] as Node[] };
  }
  // mark on pop, the way recursive DFS orders its visits
  const stack: [Node, Node | null][] = [[start, null]];
  const seen = new Set<Node>();
  let skipped: Node[] = [];
  while (stack.length) {
    const [node, parent] = stack.pop()!;
    if (seen.has(node)) {
      skipped.push(node);
      continue;
    }
    seen.add(node);
    visited.push(node);
    // push in reverse so the alphabetically first neighbor is popped first
    for (const next of [...ADJ[node]].reverse()) if (!seen.has(next)) stack.push([next, node]);
    visits.push({ node, parent, skipped, frontier: stack.map(([n]) => n), visited: [...visited] });
    skipped = [];
  }
  return { visits, leftover: skipped };
}

// Edges from the start along parent links: BFS gives true distances, DFS just tree depth.
export function depths(visits: Visit[]) {
  const d = {} as Record<Node, number>;
  for (const v of visits) d[v.node] = v.parent ? d[v.parent] + 1 : 0;
  return d;
}

export function pathTo(visits: Visit[], target: Node) {
  const parent = new Map(visits.map((v) => [v.node, v.parent]));
  const path: Node[] = [];
  for (let at: Node | null | undefined = target; at; at = parent.get(at)) path.unshift(at);
  return path;
}

/* ---------- Grid ---------- */

export const COLS = 12;
export const ROWS = 7;
export const START = 3 * COLS; // left middle
export const GOAL = 3 * COLS + COLS - 1; // right middle

// up, right, down, left
const DIRS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function neighbors(cell: number, walls: Set<number>) {
  const x = cell % COLS;
  const y = Math.floor(cell / COLS);
  const out: number[] = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
    const n = ny * COLS + nx;
    if (!walls.has(n)) out.push(n);
  }
  return out;
}

export type GridResult = { order: number[]; path: number[] };

// Searches from START until it visits GOAL. `order` is every cell visited, in order.
export function searchGrid(algo: Algo, walls: Set<number>): GridResult {
  const parent = new Map<number, number | null>();
  const order: number[] = [];
  let found = false;
  if (algo === "bfs") {
    const queue = [START];
    parent.set(START, null);
    for (let head = 0; head < queue.length && !found; head++) {
      const cell = queue[head];
      order.push(cell);
      if (cell === GOAL) found = true;
      for (const n of neighbors(cell, walls)) {
        if (parent.has(n)) continue;
        parent.set(n, cell);
        queue.push(n);
      }
    }
  } else {
    const stack: [number, number | null][] = [[START, null]];
    while (stack.length && !found) {
      const [cell, from] = stack.pop()!;
      if (parent.has(cell)) continue;
      parent.set(cell, from);
      order.push(cell);
      if (cell === GOAL) found = true;
      for (const n of neighbors(cell, walls).reverse()) if (!parent.has(n)) stack.push([n, cell]);
    }
  }
  const path: number[] = [];
  if (found) for (let at: number | null | undefined = GOAL; at !== null && at !== undefined; at = parent.get(at)) path.unshift(at);
  return { order, path };
}
