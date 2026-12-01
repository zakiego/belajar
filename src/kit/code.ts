import { esc } from "./util";

// A line ending in `//#a,b` is tagged a and b, so a step can light it with lightCode(name, "a").
export function parseCode(raw: string) {
  return raw.split("\n").map((l) => {
    const m = l.match(/\s*\/\/#([\w,-]+)\s*$/);
    return { text: m ? l.slice(0, m.index) : l, tags: m ? m[1].split(",") : [] };
  });
}

export function highlight(line: string) {
  const re = /(\/\/.*$)|(`(?:\\.|[^`])*`|"(?:\\.|[^"])*")|\b(const|let|await|async|return|if|throw|new|function)\b|\b(\d+)\b|([A-Za-z_$][\w$]*)(?=\()/g;
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    out += esc(line.slice(last, m.index));
    const cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "k" : m[4] ? "n" : "f";
    out += `<span class="tk-${cls}">${esc(m[0])}</span>`;
    last = re.lastIndex;
  }
  return out + esc(line.slice(last));
}

export function lightCode(name: string, tags?: string | string[] | null) {
  const el = document.querySelector<HTMLElement>(`[data-code="${name}"]`);
  if (!el) return;
  const list = ([] as string[]).concat(tags ?? []);
  let any = false;
  el.querySelectorAll<HTMLElement>(".ln").forEach((ln) => {
    const lineTags = (ln.dataset.tags ?? "").split(" ");
    const lit = list.some((t) => lineTags.includes(t));
    ln.classList.toggle("lit", lit);
    any ||= lit;
  });
  el.toggleAttribute("data-active", any);
}
