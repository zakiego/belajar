// Two small tables and a real join over them. No DOM here.

export type User = { id: number; name: string };
export type Order = { id: number; user_id: number; item: string };
export type JoinKind = "inner" | "left" | "right" | "full";
export type Pair = { user: User | null; order: Order | null };
export type Fate = "matched" | "kept" | "dropped";

export const USERS: User[] = [
  { id: 1, name: "Ana" },
  { id: 2, name: "Budi" },
  { id: 3, name: "Citra" },
];

// Order 104 points at user 4, who doesn't exist (no foreign key stopped it).
export const ORDERS: Order[] = [
  { id: 101, user_id: 1, item: "Book" },
  { id: 102, user_id: 1, item: "Pen" },
  { id: 103, user_id: 2, item: "Lamp" },
  { id: 104, user_id: 4, item: "Mug" },
];

export const KEYWORD: Record<JoinKind, string> = {
  inner: "INNER JOIN",
  left: "LEFT JOIN",
  right: "RIGHT JOIN",
  full: "FULL JOIN",
};

const byKey = (u: User, o: Order) => o.user_id === u.id;

// A nested-loop join: every user against every order. LEFT keeps unmatched users,
// RIGHT keeps unmatched orders, FULL keeps both, each padded with NULLs.
export function join(users: User[], orders: Order[], kind: JoinKind, on: (u: User, o: Order) => boolean = byKey): Pair[] {
  const out: Pair[] = [];
  const hit = new Set<Order>();
  for (const u of users) {
    const matches = orders.filter((o) => on(u, o));
    matches.forEach((o) => {
      hit.add(o);
      out.push({ user: u, order: o });
    });
    if (!matches.length && (kind === "left" || kind === "full")) out.push({ user: u, order: null });
  }
  if (kind === "right" || kind === "full") {
    for (const o of orders) if (!hit.has(o)) out.push({ user: null, order: o });
  }
  return out;
}

// What happened to each row of each table in the result.
export function fates(users: User[], orders: Order[], rows: Pair[]) {
  const user = new Map<number, Fate>();
  const order = new Map<number, Fate>();
  for (const u of users) {
    const mine = rows.filter((r) => r.user === u);
    user.set(u.id, mine.some((r) => r.order) ? "matched" : mine.length ? "kept" : "dropped");
  }
  for (const o of orders) {
    const mine = rows.filter((r) => r.order === o);
    order.set(o.id, mine.some((r) => r.user) ? "matched" : mine.length ? "kept" : "dropped");
  }
  return { user, order };
}

/* Where a filter goes in a LEFT JOIN */
export type Filter = "none" | "on" | "where" | "null";

export function filtered(f: Filter, item: string): Pair[] {
  if (f === "on") return join(USERS, ORDERS, "left", (u, o) => byKey(u, o) && o.item === item);
  const rows = join(USERS, ORDERS, "left");
  // WHERE runs after the join. NULL = 'Lamp' is not true, so padded rows drop out.
  if (f === "where") return rows.filter((r) => r.order?.item === item);
  if (f === "null") return rows.filter((r) => r.order === null);
  return rows;
}
