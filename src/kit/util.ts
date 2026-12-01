export const esc = (s: unknown) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const short = (s: string, n = 10) => (s.length > n ? s.slice(0, n) + "…" : s);

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function flash(el: Element | null) {
  if (!el) return;
  el.classList.add("flash");
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("flash")));
}

export const label = (text: string, extra = "") => `<div class="panel-label">${text}${extra}</div>`;

export function jsonHtml(obj: unknown, highlightKey?: string | null) {
  return JSON.stringify(obj, null, 2)
    .split("\n")
    .map((line) => {
      const m = line.match(/^(\s*)"([^"]+)": (.*?)(,?)$/);
      if (!m) return esc(line);
      const [, ind, key, val, comma] = m;
      const body = `<span class="k">"${esc(key)}"</span>: <span class="${val.startsWith('"') ? "s" : "n"}">${esc(val)}</span>`;
      return ind + (key === highlightKey ? `<span class="hl">${body}</span>` : body) + comma;
    })
    .join("\n");
}
