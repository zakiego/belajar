// A toy users table and a 3-level B-tree index on its email column.
// Leaves hold 2 keys, inner pages point to 3 leaves, the root points to 3 inner pages.

import type { DatabaseIndexesCopy } from "./copy";

export type User = { id: number; name: string; email: string };

export const DOMAIN = "@mail.test";

// Insert order, so the table is not sorted by email
const NAMES = ["Maya", "Dewi", "Rina", "Bayu", "Kiki", "Ana", "Oscar", "Gita", "Eko", "Sari", "Joko", "Citra", "Putri", "Hana", "Fajar", "Nico", "Lina", "Indra"];

export const USERS: User[] = NAMES.map((name, i) => ({ id: i + 1, name, email: name.toLowerCase() + DOMAIN }));

const chunk = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

const sorted = [...USERS].sort((a, b) => (a.email < b.email ? -1 : 1));
export const LEAVES: User[][] = chunk(sorted, 2);
export const INNERS = chunk(
  LEAVES.map((_, i) => i),
  3,
).map((children) => ({ children, keys: children.slice(1).map((c) => LEAVES[c][0].email) }));
export const ROOT = { keys: INNERS.slice(1).map((n) => LEAVES[n.children[0]][0].email) };

// Which child to follow: the first key bigger than the email, or the last child.
export const pick = (keys: string[], email: string) => {
  const i = keys.findIndex((k) => email < k);
  return i === -1 ? keys.length : i;
};

export function lookup(email: string) {
  const r = pick(ROOT.keys, email);
  const inner = INNERS[r];
  const c = pick(inner.keys, email);
  const leaf = inner.children[c];
  const hit = LEAVES[leaf].find((u) => u.email === email) ?? null;
  return { r, c, leaf, hit };
}
export type Lookup = ReturnType<typeof lookup>;

// "dewi@mail.test" shows as "dewi". Anything else shows as typed.
export const disp = (email: string) => (email.endsWith(DOMAIN) ? email.slice(0, -DOMAIN.length) : email);

// "dewi" means "dewi@mail.test", so visitors can skip the domain.
export const normalize = (raw: string) => {
  const e = raw.trim().toLowerCase();
  return !e || e.includes("@") ? e : e + DOMAIN;
};

// One line on why the walk takes a child, in the page language.
export function why(keys: string[], email: string, i: number, w: DatabaseIndexesCopy["why"]) {
  const e = disp(email);
  const k = keys.map(disp);
  if (i === 0) return w.before(e, k[0], w.sides[i]);
  if (i === keys.length) return w.after(e, k[i - 1], w.sides[i]);
  return w.between(e, k[i - 1], k[i], w.sides[i]);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// The whole tree as rows of pages. Light a page with litTree().
export function treeHtml() {
  const keys = (list: string[]) => list.map((k) => `<span>${esc(disp(k))}</span>`).join(`<i class="ix-sep" aria-hidden="true"></i>`);
  return `<div class="ix-tree">
    <div class="ix-level root"><div class="ix-page" data-page="root">${keys(ROOT.keys)}</div></div>
    <div class="ix-level inner">${INNERS.map((n, i) => `<div class="ix-page" data-page="i${i}">${keys(n.keys)}</div>`).join("")}</div>
    <div class="ix-level leaf">${LEAVES.map((l, i) => `<div class="ix-page" data-page="l${i}">${l.map((u) => `<span data-key="${u.id}">${esc(disp(u.email))}</span>`).join("")}</div>`).join("")}</div>
  </div>`;
}

export function litTree(scope: HTMLElement, pages: string[], hitId: number | null = null) {
  scope.querySelectorAll<HTMLElement>("[data-page]").forEach((p) => p.toggleAttribute("data-lit", pages.includes(p.dataset.page!)));
  scope.querySelectorAll<HTMLElement>("[data-key]").forEach((k) => k.toggleAttribute("data-hit", Number(k.dataset.key) === hitId));
}
