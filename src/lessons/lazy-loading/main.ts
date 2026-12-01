import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import {
  FEATURES,
  NET_MS_PER_KB,
  PHOTOS,
  PHOTO_KB,
  SANDBOX_KB,
  SIZE,
  TILE,
  GAP,
  inZone,
  needed,
  split,
  sum,
  type Feature,
  type ModuleId,
} from "./lazy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

/* ---------- 01 Load what the reader will see ---------- */
{
  const root = byId("flow-lazy");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const col = byId("ll-col");
  const tiles = [...col.querySelectorAll<HTMLElement>(".ll-tile")];
  const F = T.flow;
  const STEP = 2 * (TILE + GAP); // one scroll moves two photos
  const light = (tag: string | null) => {
    lightCode("html", tag);
    lightCode("browser", tag);
  };

  type State = "idle" | "loading" | "loaded" | "never";
  const setTile = (i: number, s: State) => (tiles[i].dataset.state = s);
  const setAll = (loaded: number[], rest: State = "idle") => tiles.forEach((_, i) => setTile(i, loaded.includes(i) ? "loaded" : rest));
  const scrollTo = (y: number) => (col.style.transform = `translateY(${-y}px)`);

  const requests = (list: number[], extra = "") =>
    `${label(F.requests, list.length ? ` <b>${F.total(list.length, list.length * PHOTO_KB)}</b>` : "")}<div class="ll-reqs">${
      list.length ? list.map((i) => `<span class="ll-req">photo-${i + 1}.jpg</span>`).join("") : `<span class="ll-muted">${F.none}</span>`
    }</div>${extra}`;

  // Requests go out one by one: each tile turns amber, then fills in.
  async function fetchTiles(ctx: Ctx, list: number[], before: number[]) {
    const done = [...before];
    for (const i of list) {
      setTile(i, "loading");
      done.push(i);
      panel.innerHTML = requests(done);
      await ctx.wait(220);
    }
    await ctx.wait(300);
    list.forEach((i) => setTile(i, "loaded"));
  }

  const all = Array.from({ length: PHOTOS }, (_, i) => i);
  const first = inZone(0);
  const later = inZone(STEP);
  const seen = [...new Set([...first, ...later])];

  const steps: Step[] = [
    {
      caption: F.start,
      button: F.loadPage,
      enter() {
        light(null);
        scrollTo(0);
        setAll([]);
        panel.innerHTML = requests([]);
      },
    },
    {
      pending: F.loadingPage,
      caption: F.eagerAll,
      button: F.addLazy,
      async enter(ctx) {
        light("eager");
        scrollTo(0);
        setAll([]);
        panel.innerHTML = requests([]);
        await fetchTiles(ctx, all, []);
      },
    },
    {
      pending: F.loadingPage,
      caption: F.lazyFirst,
      button: F.scroll,
      async enter(ctx) {
        light("lazy");
        scrollTo(0);
        setAll([]);
        panel.innerHTML = requests([]);
        await ctx.wait(300);
        await fetchTiles(ctx, first, []);
      },
    },
    {
      pending: F.scrolling,
      caption: F.scrolled,
      button: F.leave,
      async enter(ctx) {
        light("scroll");
        // Set the end position first, so nothing jumps back when the animation ends
        scrollTo(STEP);
        setAll(first);
        panel.innerHTML = requests(first);
        await ctx.animate(col, [{ transform: "translateY(0px)" }, { transform: `translateY(${-STEP}px)` }], {
          duration: 1400,
          easing: "cubic-bezier(0.65, 0, 0.35, 1)",
        });
        await fetchTiles(
          ctx,
          later.filter((i) => !first.includes(i)),
          first,
        );
      },
    },
    {
      caption: F.left(PHOTOS * PHOTO_KB - seen.length * PHOTO_KB),
      button: F.startOver,
      enter() {
        light(null);
        scrollTo(STEP);
        setAll(seen, "never");
        panel.innerHTML = `<div class="compare" style="margin-top:0">
            <div><span class="lab">${F.eagerLabel}</span><span class="val">${F.total(PHOTOS, PHOTOS * PHOTO_KB)}</span></div>
            <div><span class="lab">${F.lazyLabel}</span><span class="val ll-good">${F.total(seen.length, seen.length * PHOTO_KB)}</span></div>
          </div>
          <p class="note">${svg("gauge")}${F.marginNote}</p>`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 IntersectionObserver ---------- */
{
  const O = T.observer;
  const scroller = byId("io-scroller");
  const cards = [...scroller.querySelectorAll<HTMLElement>(".ll-card")];
  const marginNow = byId("io-margin-now");
  const countEl = byId("io-count");
  const kbEl = byId("io-kb");
  const log = byId("io-log");
  const status = byId("io-status");
  const TOTAL = sum(SANDBOX_KB);
  const LOG_MAX = 6;
  const loaded = new Set<number>();
  let mode: "eager" | "lazy" = "lazy";
  let margin = 0;
  let io: IntersectionObserver | null = null;

  // A tiny generated "photo": sky, sun and a hill, different for each card. No network.
  const photo = (i: number) => {
    const sun = 30 + ((i * 37) % 100);
    const h = 52 + ((i * 13) % 20);
    return `<svg viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true"><rect class="sky" width="160" height="90"/><circle class="sun" cx="${sun}" cy="${24 + (i % 3) * 6}" r="9"/><path class="hill" d="M0 90 L0 ${h} Q 50 ${h - 26} 90 ${h + 4} T 160 ${h - 8} L160 90 Z"/></svg>`;
  };

  function figures() {
    const kb = sum([...loaded].map((i) => SANDBOX_KB[i]));
    countEl.textContent = `${loaded.size} / ${cards.length}`;
    kbEl.textContent = `${kb} / ${TOTAL} KB`;
    status.className = `status ${loaded.size === cards.length ? "" : "ok"}`;
    status.innerHTML = loaded.size === cards.length ? O.allIn : `${svg("check")}${O.status(loaded.size, cards.length, TOTAL - kb)}`;
  }
  function addLog(text: string) {
    log.insertAdjacentHTML("afterbegin", `<li class="reveal">${esc(text)}</li>`);
    while (log.children.length > LOG_MAX) log.lastElementChild!.remove();
  }
  function load(i: number) {
    if (loaded.has(i)) return;
    loaded.add(i);
    cards[i].classList.add("loaded");
    cards[i].querySelector(".ll-img")!.innerHTML = photo(i);
  }

  function observe() {
    io?.disconnect();
    io = null;
    if (mode === "eager") {
      cards.forEach((_, i) => load(i));
      addLog(O.eagerAll(cards.length));
      lightCode("observer", null);
      figures();
      return;
    }
    io = new IntersectionObserver(
      (entries) => {
        let hit = false;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = cards.indexOf(e.target as HTMLElement);
          load(i);
          addLog(O.entry(i + 1, e.intersectionRatio.toFixed(2)));
          io?.unobserve(e.target);
          hit = true;
        }
        if (hit) {
          lightCode("observer", "hit");
          flash(kbEl);
          figures();
        }
      },
      { root: scroller, rootMargin: `0px 0px ${margin}px 0px` },
    );
    cards.forEach((c, i) => {
      if (!loaded.has(i)) io!.observe(c);
    });
    lightCode("observer", margin ? ["observe", "margin"] : "observe");
    figures();
  }

  function reset() {
    scroller.scrollTop = 0;
    loaded.clear();
    cards.forEach((c) => {
      c.classList.remove("loaded");
      c.querySelector(".ll-img")!.innerHTML = "";
    });
    log.innerHTML = "";
  }

  byId("io-mode").addEventListener("valuechange", (e) => {
    mode = ((e as CustomEvent<{ value: string | null }>).detail.value ?? mode) as "eager" | "lazy";
    reset();
    observe();
  });
  byId("io-margin").addEventListener("valuechange", (e) => {
    margin = Number((e as CustomEvent<{ value: number }>).detail.value);
    marginNow.textContent = `${margin}px`;
    if (mode === "lazy") {
      observe();
      addLog(O.newMargin(margin));
    }
  });
  byId("io-reset").addEventListener("action", () => {
    reset();
    observe();
    addLog(O.reset);
  });
  observe();
  status.className = "status";
  status.textContent = O.idle;
}

/* ---------- 03 Code splitting ---------- */
{
  const S = T.split;
  const chunksEl = byId("cs-chunks");
  const initialEl = byId("cs-initial");
  const clickedEl = byId("cs-clicked");
  const neverEl = byId("cs-never");
  const log = byId("cs-log");
  const status = byId("cs-status");
  const FILE: Record<ModuleId, string> = {
    main: "main.js",
    router: "router.js",
    ui: "ui.js",
    chart: "chart.js",
    scale: "d3-scale",
    editor: "editor.js",
    markdown: "markdown-it",
    report: "report.js",
    pdf: "jspdf",
  };
  const lazy = new Set<Feature>();
  const loaded = new Set<string>();
  const BASE = split(new Set()).initial.kb;

  function paint() {
    const s = split(lazy);
    const chunk = (name: string, mods: ModuleId[], kb: number, cls: string) =>
      `<div class="ll-chunk ${cls}"><div class="ll-chunk-head"><span class="ll-chunk-name">${esc(name)}.js</span><span class="ll-chunk-kb">${S.kb(kb)}</span></div><div class="ll-mods">${mods
        .map((m) => `<span class="ll-mod" style="flex-grow:${SIZE[m]}">${esc(FILE[m])}</span>`)
        .join("")}</div></div>`;
    chunksEl.innerHTML =
      chunk(s.initial.name, s.initial.modules, s.initial.kb, "first") +
      s.lazy.map((c) => chunk(c.name, c.modules, c.kb, loaded.has(c.name) ? "lazy got" : "lazy")).join("") +
      (s.lazy.some((c) => c.for.length > 1) ? `<p class="note">${svg("split")}${S.sharedNote}</p>` : "");

    const clicked = sum(s.lazy.filter((c) => loaded.has(c.name)).map((c) => c.kb));
    initialEl.textContent = S.kb(s.initial.kb);
    clickedEl.textContent = S.kb(clicked);
    neverEl.textContent = S.kb(s.total - s.initial.kb - clicked);
    neverEl.className = `val ${s.total - s.initial.kb - clicked ? "ll-good" : ""}`;

    status.className = `status ${lazy.size ? "ok" : "bad"}`;
    status.innerHTML = lazy.size ? `${svg("check")}${S.someLazy(BASE - s.initial.kb)}` : `${svg("warning")}${S.allStatic}`;
    const tags = [...(lazy.size < FEATURES.length ? ["static"] : []), ...(lazy.size ? ["lazy"] : [])];
    lightCode("imports", tags);
    return s;
  }

  function open(f: Feature) {
    const s = split(lazy);
    let text: string;
    if (!lazy.has(f)) text = `${S.features[f]}: ${S.inMain}`;
    else {
      const need = needed(s, f, loaded);
      if (!need.length) text = `${S.features[f]}: ${S.alreadyLoaded}`;
      else {
        const kb = sum(need.map((c) => c.kb));
        need.forEach((c) => loaded.add(c.name));
        text = S.chunkLoaded(need.map((c) => `${c.name}.js`).join(" + "), kb, S.ms(kb * NET_MS_PER_KB));
        lightCode("imports", "lazy");
      }
    }
    log.insertAdjacentHTML("afterbegin", `<li class="reveal">${esc(text)}</li>`);
    while (log.children.length > 4) log.lastElementChild!.remove();
    paint();
    lightCode("imports", lazy.has(f) ? "lazy" : "static");
    flash(clickedEl);
  }

  document.querySelectorAll<HTMLElement>("#split ui-switch").forEach((sw) => {
    sw.addEventListener("checkedchange", (e) => {
      const f = sw.dataset.feature as Feature;
      if ((e as CustomEvent<{ value: boolean }>).detail.value) lazy.add(f);
      else lazy.delete(f);
      loaded.clear();
      log.innerHTML = "";
      paint();
    });
  });
  document.querySelectorAll<HTMLElement>("#split [data-open]").forEach((b) => {
    b.addEventListener("action", () => open(b.dataset.open as Feature));
  });
  paint();
}
