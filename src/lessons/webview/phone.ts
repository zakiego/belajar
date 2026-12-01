import { svg } from "../../kit/icons";
import { esc } from "../../kit/util";

type Part = "addr" | "title" | "web" | "foot";

export type PhoneOpts = {
  // native title bar, drawn by the app
  title?: string;
  // HTML drawn inside the web area
  web?: string;
  // an empty WebView, with this text in the middle
  empty?: string;
  // native button at the bottom
  foot?: string;
  // a browser's own address bar, for the in-app and system browser (the system one has no close button)
  url?: string;
  browser?: "tab" | "system";
  // parts that rise in, with their delay in ms
  reveal?: Partial<Record<Part, number>>;
};

// A small phone: native chrome around a web area. Parts are plain markup, so a step can redraw it at will.
export function phone(o: PhoneOpts) {
  const el = (part: Part, cls: string, inner: string) => {
    const d = o.reveal?.[part];
    return d === undefined ? `<div class="${cls}">${inner}</div>` : `<div class="${cls} reveal" style="--d:${d}ms">${inner}</div>`;
  };
  const out: string[] = [];
  if (o.url) {
    const close = o.browser === "tab" ? `<span class="ph-close">${svg("x")}</span>` : "";
    out.push(el("addr", "ph-addr", `${close}<span class="ph-lock">${svg("lock")}</span><span class="ph-host">${esc(o.url)}</span>`));
  }
  if (o.title) out.push(el("title", "ph-title", `${svg("back")}<span>${esc(o.title)}</span>`));
  if (o.web !== undefined) out.push(el("web", "ph-web", o.web));
  else if (o.empty !== undefined) out.push(el("web", "ph-web empty", `<span>${esc(o.empty)}</span>`));
  else out.push(`<div class="ph-gap"></div>`);
  if (o.foot) out.push(el("foot", "ph-foot", esc(o.foot)));
  return `<div class="phone${o.browser ? ` ${o.browser}` : ""}">${out.join("")}</div>`;
}

// The home screen before the app opens: one app icon.
export const phoneOff = () => `<div class="phone off"><span class="ph-app">${svg("layers")}</span><span class="ph-app-name">Shop</span></div>`;

// A native toast, floating over the bottom of the phone.
export const toast = (text: string) => `<div class="ph-toast-wrap"><div class="ph-toast reveal">${esc(text)}</div></div>`;
