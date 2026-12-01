import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const hx = (n: number, width = 2) => n.toString(16).toUpperCase().padStart(width, "0");
const bin = (n: number) => n.toString(2).padStart(8, "0");
const charOf = (v: number) => (v === 0 ? "\\0" : v === 32 ? "␣" : v > 32 && v < 127 ? esc(String.fromCharCode(v)) : "·");
const statusHtml = (el: HTMLElement, kind: "" | "ok" | "bad" | "warn", text: string) => {
  el.className = `status ${kind}`;
  const icon = kind === "ok" ? svg("check") : kind === "bad" ? svg("x") : kind === "warn" ? svg("warning") : "";
  el.innerHTML = icon + text;
};

/* ---------- 01 Bytes at addresses ---------- */
{
  const root = byId("flow-bytes");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const BASE = 0x1000;
  const CELLS = 16;
  const state = { word: "" };
  const light = (tag: string | null) => lightCode("bytes", tag);
  const addr = (i: number) => `0x${hx(BASE + i, 4)}`;
  const values = () => [...[...state.word].map((c) => c.charCodeAt(0)), 0];
  const input = () => panel.querySelector("input");

  const cellHtml = (i: number, v: number | null, anim = false) =>
    `<span class="addr">${addr(i)}</span><span class="val${anim ? " reveal" : ""}">${v === null ? "··" : hx(v)}</span><span class="chr${anim ? " reveal" : ""}">${v === null ? "" : charOf(v)}</span>`;
  // filled: how many of the word's bytes (plus the end byte) are written so far
  const gridHtml = (filled: number, ptr: number | null = null) => {
    const vals = values();
    let html = "";
    for (let i = 0; i < CELLS; i++) {
      const v = i < filled ? vals[i] : null;
      html += `<div class="cell${v === null ? " empty" : ""}${i === ptr ? " ptr" : ""}" data-i="${i}">${cellHtml(i, v)}</div>`;
    }
    return `<div class="cells" data-cells>${html}</div>`;
  };
  const cell = (i: number) => panel.querySelector<HTMLElement>(`.cell[data-i="${i}"]`)!;
  const memLabel = () => label(T.bytes.memory, ` <b>${T.bytes.range(addr(0), addr(CELLS - 1))}</b>`);
  const detail = (html: string) => `<p class="byte-detail reveal">${html}</p>`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.bytes.write,
      button: T.bytes.storeIt,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        panel.innerHTML = `<ui-field class="field"><ui-field-label>${T.bytes.word}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.word)}" placeholder="${T.bytes.wordPlaceholder}" maxlength="8" pattern="[ -~]+" title="${T.bytes.wordTitle}" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
          <div style="margin-top:24px">${memLabel()}${gridHtml(0)}</div>`;
        const el = input()!;
        el.addEventListener("input", () => (state.word = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: T.bytes.storing,
      caption: T.bytes.eachLetter,
      button: T.bytes.markEnd,
      async enter(ctx) {
        light("store");
        const vals = values();
        panel.innerHTML = `${memLabel()}${gridHtml(0)}<div data-detail></div>`;
        const out = panel.querySelector<HTMLElement>("[data-detail]")!;
        for (let i = 0; i < vals.length - 1; i++) {
          const v = vals[i];
          const c = cell(i);
          c.classList.remove("empty");
          c.innerHTML = cellHtml(i, v, true);
          out.innerHTML = detail(T.bytes.letterIs(charOf(v), v, `0x${hx(v)}`, bin(v), addr(i)));
          await ctx.wait(700);
        }
      },
    },
    {
      pending: T.bytes.writingEnd,
      caption: T.bytes.zeroByte,
      button: T.bytes.pointAt,
      async enter(ctx) {
        light("end");
        const n = values().length;
        panel.innerHTML = `${memLabel()}${gridHtml(n - 1)}`;
        await ctx.wait(300);
        const c = cell(n - 1);
        c.classList.remove("empty");
        c.innerHTML = cellHtml(n - 1, 0, true);
        panel.insertAdjacentHTML("beforeend", detail(T.bytes.takes(state.word.length, n, addr(0), addr(n - 1))));
        await ctx.wait(600);
      },
    },
    {
      pending: T.bytes.making,
      caption: T.bytes.pointerIs,
      button: T.bytes.readP1,
      async enter(ctx) {
        light("ptr");
        const n = values().length;
        panel.innerHTML = `${memLabel()}${gridHtml(n)}
          <div class="ptr-box reveal"><span class="ptr-name">p</span><span>${T.bytes.holds(addr(0))}</span></div>`;
        await ctx.wait(500);
        cell(0).classList.add("ptr");
        await ctx.wait(400);
      },
    },
    {
      pending: T.bytes.reading,
      caption: () => (state.word.length > 1 ? T.bytes.addsOne : T.bytes.landsOnEnd),
      button: T.bytes.startOver,
      async enter(ctx) {
        light("read");
        const vals = values();
        panel.innerHTML = `${memLabel()}${gridHtml(vals.length, 0)}
          <div class="ptr-box"><span class="ptr-name">p</span><span>${T.bytes.holds(addr(0))}</span></div>`;
        await ctx.wait(400);
        cell(0).classList.remove("ptr");
        cell(1).classList.add("ptr");
        panel.insertAdjacentHTML("beforeend", detail(T.bytes.p1Holds(addr(1), `0x${hx(vals[1])}`, vals[1] === 0 ? T.bytes.endMarker : T.bytes.letter(charOf(vals[1])))));
        await ctx.wait(600);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Caches ---------- */
{
  const root = byId("flow-cache");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (tag: string | string[] | null) => lightCode("cache", tag);
  const LEVELS = [
    { id: "l1", name: "L1", ns: 1 },
    { id: "l2", name: "L2", ns: 4 },
    { id: "ram", name: "RAM", ns: 100 },
  ];
  const MISS = LEVELS.reduce((sum, l) => sum + l.ns, 0);
  const LINE = 64;
  const IN_ORDER = (MISS + (LINE - 1) * LEVELS[0].ns) / LINE;

  const row = (name: string, hit: boolean, ns: number) =>
    `<div class="lat-row ${hit ? "hit" : "miss"} reveal"><span class="lab">${name}</span><span class="res">${svg(hit ? "check" : "x")}${hit ? T.cache.hasIt : T.cache.miss}</span><span class="ns">+${ns} ns</span></div>`;
  const total = (ns: number) => ` <b data-total>${ns} ns</b>`;
  const setTotal = (ns: number) => {
    const el = panel.querySelector<HTMLElement>("[data-total]");
    if (!el) return;
    el.textContent = `${ns} ns`;
    flash(el);
  };
  const lineHtml = (anim: boolean) => {
    let cells = "";
    for (let i = 0; i < LINE; i++) cells += `<i class="${i === 0 ? "first" : i === 1 ? "second" : ""}${anim ? " reveal" : ""}" style="--d:${i * 12}ms"></i>`;
    return `<div class="line-strip" aria-hidden="true">${cells}</div>`;
  };
  const max = (a: number, b: number) => Math.max(a, b);
  const bars = (rows: { k: string; ns: number; text: string }[], d = 0) => {
    const top = rows.reduce((m, x) => max(m, x.ns), 0);
    return `<div class="lat-bars">${rows
      .map((x, i) => `<div class="lat-bar"><span class="lab">${x.k}</span><span class="track"><i style="--s:${max(x.ns / top, 0.015)};--d:${d + i * 250}ms"></i></span><span class="ns">${x.text}</span></div>`)
      .join("")}</div>`;
  };

  const steps: Step[] = [
    {
      caption: T.cache.wants,
      button: T.cache.readA0,
      enter() {
        light(null);
        flow.active("cpu");
        panel.innerHTML = `${label(T.cache.whereLive)}
          <div class="levels">
            <div><span class="lab">${T.cache.registers}</span><span>${T.cache.registersText}</span><span class="ns">~0.3 ns</span></div>
            <div><span class="lab">L1</span><span>${T.cache.l1Text}</span><span class="ns">~1 ns</span></div>
            <div><span class="lab">L2</span><span>${T.cache.l2Text}</span><span class="ns">~4 ns</span></div>
            <div><span class="lab">RAM</span><span>${T.cache.ramText}</span><span class="ns">~100 ns</span></div>
          </div>`;
      },
    },
    {
      pending: T.cache.looking0,
      caption: T.cache.goesOut,
      button: T.cache.bringBack,
      async enter(ctx) {
        light("miss");
        flow.active("cpu");
        panel.innerHTML = `${label(T.cache.readA0, total(0))}<div class="lat-rows"></div>`;
        const rows = panel.querySelector<HTMLElement>(".lat-rows")!;
        let from = "cpu";
        let spent = 0;
        for (const l of LEVELS) {
          await flow.move(ctx, from, l.id, "a[0]?");
          flow.active(l.id);
          spent += l.ns;
          rows.insertAdjacentHTML("beforeend", row(l.name, l.id === "ram", l.ns));
          setTotal(spent);
          from = l.id;
        }
      },
    },
    {
      pending: T.cache.copying,
      caption: T.cache.sendsLine,
      button: T.cache.readA1,
      async enter(ctx) {
        light("line");
        flow.active("ram");
        panel.innerHTML = `${label(T.cache.oneLine, ` <b>${T.bytes.range("a[0]", "a[63]")}</b>`)}${lineHtml(true)}`;
        await flow.move(ctx, "ram", "l2", T.cache.bytes64);
        flow.active("l2");
        await flow.move(ctx, "l2", "l1", T.cache.bytes64);
        flow.active("l1");
        await flow.move(ctx, "l1", "cpu", "a[0]", "ok");
        flow.active("cpu");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${T.cache.arrived(MISS)}</div>`);
      },
    },
    {
      pending: T.cache.looking1,
      caption: T.cache.sameLine,
      button: T.cache.readWhole,
      async enter(ctx) {
        light("hit");
        flow.active("cpu");
        panel.innerHTML = `${label(T.cache.readA1, total(0))}<div class="lat-rows"></div>`;
        const rows = panel.querySelector<HTMLElement>(".lat-rows")!;
        await flow.move(ctx, "cpu", "l1", "a[1]?");
        flow.active("l1");
        rows.insertAdjacentHTML("beforeend", row("L1", true, LEVELS[0].ns));
        setTotal(LEVELS[0].ns);
        await flow.move(ctx, "l1", "cpu", "a[1]", "ok");
        flow.active("cpu");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div style="margin-top:20px">${label(T.cache.oneRead)}${bars([
            { k: T.cache.a0Miss, ns: MISS, text: `${MISS} ns` },
            { k: T.cache.a1Hit, ns: LEVELS[0].ns, text: `${LEVELS[0].ns} ns` },
          ])}</div>`,
        );
        await ctx.wait(900);
      },
    },
    {
      pending: T.cache.adding,
      caption: T.cache.inOrderCaption,
      button: T.cache.startOver,
      async enter(ctx) {
        light(["walk", "random"]);
        flow.active(null);
        const ms = (ns: number) => `${Math.round(ns * 10) / 10} ms`;
        panel.innerHTML = `${label(T.cache.sumMillion)}${bars([
          { k: T.cache.inOrder, ns: IN_ORDER, text: ms(IN_ORDER) },
          { k: T.cache.random, ns: MISS, text: `~${ms(MISS)}` },
        ])}
          <p class="byte-detail reveal" style="--d:900ms">${T.cache.slower(Math.round(MISS / IN_ORDER))}</p>`;
        await ctx.wait(1200);
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}

/* ---------- 03 Power off ---------- */
{
  const input = byId("note-input") as HTMLInputElement;
  const powerInput = byId("power-input");
  const ramDev = byId("ram-dev");
  const ramBytes = byId("ram-bytes");
  const diskBytes = byId("disk-bytes");
  const ramNote = byId("ram-note");
  const status = byId("vol-status");
  const saveWrap = byId("save-wrap");
  const loadWrap = byId("load-wrap");
  const N = 16;
  const enc = new TextEncoder();
  let on = true;
  let ram = "";
  let disk: string | null = null;
  let wiped = false;
  let shownRam = "";
  let shownDisk: string | null = null;

  const bytesOf = (text: string | null) => (text === null ? [] : [...enc.encode(text).slice(0, N)]);
  function renderBytes(el: HTMLElement, text: string | null, before: string | null) {
    const now = bytesOf(text);
    const old = bytesOf(before);
    let html = "";
    for (let i = 0; i < N; i++) {
      const v = i < now.length ? now[i] : null;
      const anim = v !== null && v !== (i < old.length ? old[i] : null);
      html += `<span class="byte${v === null ? " empty" : ""}"><span class="val${anim ? " reveal" : ""}">${v === null ? "··" : hx(v)}</span><span class="chr">${v === null ? "" : charOf(v)}</span></span>`;
    }
    el.innerHTML = html;
  }

  function paint() {
    renderBytes(ramBytes, ram, shownRam);
    renderBytes(diskBytes, disk, shownDisk);
    shownRam = ram;
    shownDisk = disk;
    ramDev.classList.toggle("off", !on);
    ramNote.textContent = on ? "" : T.power.noPower;
    input.disabled = !on;
    saveWrap.toggleAttribute("disabled", !on || !ram || ram === disk);
    loadWrap.toggleAttribute("disabled", !on || disk === null || ram === disk);

    if (!on) statusHtml(status, "bad", disk !== null ? T.power.wipedSaved : T.power.wipedLost);
    else if (!ram && disk !== null && wiped) statusHtml(status, "warn", T.power.startsEmpty);
    else if (!ram) statusHtml(status, "", T.power.write);
    else if (ram === disk) statusHtml(status, "ok", T.power.same);
    else statusHtml(status, "warn", T.power.onlyRam);
  }

  input.addEventListener("input", () => {
    ram = input.value;
    wiped = false;
    lightCode("power", ram ? "write" : null);
    paint();
  });
  saveWrap.addEventListener("action", () => {
    if (!on || !ram) return;
    disk = ram;
    lightCode("power", "save");
    paint();
    flash(byId("disk-dev"));
  });
  loadWrap.addEventListener("action", () => {
    if (!on || disk === null) return;
    ram = disk;
    input.value = disk;
    wiped = false;
    lightCode("power", "load");
    paint();
    flash(ramDev);
  });
  powerInput.addEventListener("valuechange", (e) => {
    const value = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (!value) return;
    on = value === "on";
    if (!on) {
      ram = "";
      input.value = "";
      wiped = true;
      lightCode("power", "off");
    } else {
      lightCode("power", disk !== null ? "load" : null);
    }
    paint();
  });
  paint();
}

/* ---------- 04 Out of memory ---------- */
{
  type AppId = "browser" | "editor" | "game";
  type Slot = AppId | "os" | null;
  // One block is 512 MB, so RAM is 8 GB and the OS keeps 2 GB.
  const APPS: Record<AppId, { name: string; blocks: number }> = {
    browser: { name: T.apps.browser, blocks: 6 },
    editor: { name: T.apps.editor, blocks: 2 },
    game: { name: T.apps.game, blocks: 8 },
  };
  const IDS = Object.keys(APPS) as AppId[];
  const RAM = 16;
  const OS = 4;
  const SWAP = 8;
  const ram: Slot[] = Array.from({ length: RAM }, (_, i) => (i < OS ? "os" : null));
  const swap: Slot[] = Array.from({ length: SWAP }, () => null);
  const lastUsed: Record<AppId, number> = { browser: 0, editor: 0, game: 0 };
  const changed = new Set<string>();
  let tick = 0;

  const ramEl = byId("ram-pages");
  const swapEl = byId("swap-pages");
  const ramUsed = byId("ram-used");
  const swapUsed = byId("swap-used");
  const status = byId("swap-status");
  const rows = [...byId("apps").querySelectorAll<HTMLElement>("[data-app]")];
  const gb = (blocks: number) => `${blocks / 2} GB`;
  const count = (slots: Slot[], s: Slot) => slots.filter((x) => x === s).length;
  const isOpen = (a: AppId) => lastUsed[a] > 0;
  const current = () => IDS.reduce<AppId | null>((best, a) => (isOpen(a) && (!best || lastUsed[a] > lastUsed[best]) ? a : best), null);

  // Moves blocks of the least recently used apps to swap until n blocks of RAM are free.
  function evict(n: number, keep: AppId) {
    const victims = new Set<AppId>();
    let moved = 0;
    while (moved < n) {
      const v = IDS.filter((a) => a !== keep && isOpen(a) && ram.includes(a)).sort((a, b) => lastUsed[a] - lastUsed[b])[0];
      const si = swap.indexOf(null);
      if (!v || si < 0) break;
      const ri = ram.lastIndexOf(v);
      ram[ri] = null;
      swap[si] = v;
      changed.add(`r${ri}`).add(`s${si}`);
      victims.add(v);
      moved++;
    }
    return { moved, victims: [...victims].map((a) => APPS[a].name).join(T.swap.and) };
  }
  function place(a: AppId, n: number, from: Slot[] | null) {
    for (let k = 0; k < n; k++) {
      const ri = ram.indexOf(null);
      if (ri < 0) return;
      if (from) {
        const si = from.indexOf(a);
        from[si] = null;
        changed.add(`s${si}`);
      }
      ram[ri] = a;
      changed.add(`r${ri}`);
    }
  }

  function open(a: AppId) {
    lastUsed[a] = ++tick;
    const need = APPS[a].blocks;
    const out = evict(need - count(ram, null), a);
    place(a, need, null);
    if (out.moved) {
      statusHtml(status, "warn", T.swap.movedOut(gb(out.moved), out.victims));
      lightCode("swap", ["open", "swapout"]);
    } else {
      statusHtml(status, "ok", T.swap.allInRam(APPS[a].name));
      lightCode("swap", "open");
    }
  }
  function switchTo(a: AppId) {
    lastUsed[a] = ++tick;
    const back = count(swap, a);
    if (!back) {
      statusHtml(status, "ok", T.swap.instant(APPS[a].name));
      lightCode("swap", null);
      return;
    }
    evict(back - count(ram, null), a);
    place(a, back, swap);
    statusHtml(status, "warn", T.swap.cameBack(gb(back)));
    lightCode("swap", "fault");
  }
  function close(a: AppId) {
    const freed = count(ram, a) + count(swap, a);
    lastUsed[a] = 0;
    [ram, swap].forEach((slots, k) =>
      slots.forEach((s, i) => {
        if (s !== a) return;
        slots[i] = null;
        changed.add(`${k ? "s" : "r"}${i}`);
      }),
    );
    statusHtml(status, "ok", T.swap.closed(APPS[a].name, gb(freed)));
    lightCode("swap", "close");
  }

  const pagesHtml = (slots: Slot[], prefix: string) =>
    slots.map((s, i) => `<i class="pg ${s ?? "free"}${changed.has(prefix + i) && s ? " reveal" : ""}"></i>`).join("");

  function paint() {
    ramEl.innerHTML = pagesHtml(ram, "r");
    swapEl.innerHTML = pagesHtml(swap, "s");
    changed.clear();
    const usedRam = RAM - count(ram, null);
    const usedSwap = SWAP - count(swap, null);
    ramUsed.textContent = T.swap.of(gb(usedRam), gb(RAM));
    swapUsed.textContent = gb(usedSwap);
    ramEl.classList.toggle("full", usedRam === RAM);
    const cur = current();
    rows.forEach((row) => {
      const a = row.dataset.app as AppId;
      const out = count(swap, a);
      row.toggleAttribute("data-active", a === cur);
      row.querySelector<HTMLElement>("[data-state]")!.textContent = !isOpen(a) ? T.swap.closedState : out ? T.swap.onDisk(gb(out)) : T.swap.inRam;
      const openWrap = row.querySelector<HTMLElement>("[data-open]")!;
      openWrap.querySelector("button")!.textContent = isOpen(a) ? T.swap.switchTo : T.swap.open;
      const idle = isOpen(a) && a === cur && !out;
      openWrap.toggleAttribute("disabled", idle);
      openWrap.toggleAttribute("focusable-when-disabled", idle);
      row.querySelector<HTMLElement>("[data-close]")!.hidden = !isOpen(a);
    });
  }

  rows.forEach((row) => {
    const a = row.dataset.app as AppId;
    row.querySelector("[data-open]")!.addEventListener("action", () => {
      if (isOpen(a)) switchTo(a);
      else open(a);
      paint();
    });
    row.querySelector("[data-close]")!.addEventListener("action", () => {
      close(a);
      paint();
      row.querySelector<HTMLElement>("[data-open] button")?.focus();
    });
  });
  statusHtml(status, "", T.swap.start);
  paint();
}
