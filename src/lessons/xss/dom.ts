import { pick } from "../../kit/lang";
import { esc } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy).dom;

// Visitor HTML is never put in the live page. DOMParser builds an inert document:
// scripts don't run, handlers don't fire and images don't load. We only read its tree.
export function parseInert(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<!doctype html><body>${html}`, "text/html").body;
}

export type Hit = { kind: "script" | "handler" | "url"; code: string; when: string; el: Element; attr?: string };

const ON_LOAD = new Set(["onerror", "onload", "onpageshow", "onbegin", "onanimationstart", "ontoggle", "onfocus"]);
const URL_ATTRS = ["href", "src", "action", "formaction", "xlink:href"];

const isJsUrl = (v: string) =>
  v
    .replace(/[\u0000- ]/g, "")
    .toLowerCase()
    .startsWith("javascript:");

// Everything in the tree a browser would treat as code.
export function findHits(root: Element): Hit[] {
  const hits: Hit[] = [];
  for (const el of root.querySelectorAll("*")) {
    if (el.localName === "script") {
      const src = el.getAttribute("src");
      hits.push({ kind: "script", code: src ? T.loadSrc(src) : (el.textContent ?? "").trim(), when: T.onLoad, el });
    }
    for (const a of el.attributes) {
      const name = a.name.toLowerCase();
      if (name.startsWith("on")) {
        hits.push({ kind: "handler", code: a.value.trim(), when: ON_LOAD.has(name) ? T.onLoad : T.onEvent(name.slice(2)), el, attr: a.name });
      } else if (URL_ATTRS.includes(name) && isJsUrl(a.value)) {
        hits.push({ kind: "url", code: a.value.trim().replace(/^javascript:\s*/i, ""), when: T.onClick, el, attr: a.name });
      }
    }
  }
  return hits;
}

const ATTR_MAX = 48;
const TEXT_MAX = 60;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);

// The parsed tree as indented lines. Anything that would run is marked bad.
export function treeHtml(root: Element, hits: Hit[] = []): string {
  const bad = new Set(hits.map((h) => h.el));
  const badAttr = (el: Element, name: string) => hits.some((h) => h.el === el && h.attr === name);
  const lines: string[] = [];
  const walk = (node: Node, depth: number) => {
    const pad = "  ".repeat(depth);
    if (node.nodeType === Node.TEXT_NODE) {
      const t = node.textContent ?? "";
      if (t.trim()) lines.push(`${pad}<span class="t">${esc(JSON.stringify(clip(t, TEXT_MAX)))}</span>`);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const attrs = [...el.attributes]
      .map((a) => {
        const html = `${esc(a.name)}=<span class="v">"${esc(clip(a.value, ATTR_MAX))}"</span>`;
        return badAttr(el, a.name) ? `<span class="bad">${html}</span>` : html;
      })
      .join(" ");
    const open = `&lt;${esc(el.localName)}${attrs ? " " + attrs : ""}&gt;`;
    lines.push(`${pad}<span class="${bad.has(el) && el.localName === "script" ? "el bad" : "el"}">${open}</span>`);
    el.childNodes.forEach((c) => walk(c, depth + 1));
  };
  root.childNodes.forEach((c) => walk(c, 0));
  return lines.join("\n");
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
