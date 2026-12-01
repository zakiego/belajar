import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";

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
  const memLabel = () => label("Memory", ` <b>${addr(0)} to ${addr(CELLS - 1)}</b>`);
  const detail = (html: string) => `<p class="byte-detail reveal">${html}</p>`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Write a short word to put in memory",
      button: "Store it",
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        panel.innerHTML = `<ui-field class="field"><ui-field-label>Word</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.word)}" placeholder="Like hello" maxlength="8" pattern="[ -~]+" title="Plain letters, digits and symbols" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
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
      pending: "Storing…",
      caption: "Each letter is a number, and each number takes one byte at the next address",
      button: "Mark the end",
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
          out.innerHTML = detail(`<b>${charOf(v)}</b> is ${v}, which is <b>0x${hx(v)}</b>, which is <b>${bin(v)}</b> in bits, at ${addr(i)}`);
          await ctx.wait(700);
        }
      },
    },
    {
      pending: "Writing the end…",
      caption: "A 0 byte marks where the word stops. Memory has no other way to tell",
      button: "Point at it",
      async enter(ctx) {
        light("end");
        const n = values().length;
        panel.innerHTML = `${memLabel()}${gridHtml(n - 1)}`;
        await ctx.wait(300);
        const c = cell(n - 1);
        c.classList.remove("empty");
        c.innerHTML = cellHtml(n - 1, 0, true);
        panel.insertAdjacentHTML("beforeend", detail(`${state.word.length} letters take ${n} bytes: <b>${addr(0)}</b> to <b>${addr(n - 1)}</b>`));
        await ctx.wait(600);
      },
    },
    {
      pending: "Making a pointer…",
      caption: "A pointer is just a number: the address of the first byte",
      button: "Read p[1]",
      async enter(ctx) {
        light("ptr");
        const n = values().length;
        panel.innerHTML = `${memLabel()}${gridHtml(n)}
          <div class="ptr-box reveal"><span class="ptr-name">p</span><span>at 0x2000, holds <b>${addr(0)}</b></span></div>`;
        await ctx.wait(500);
        cell(0).classList.add("ptr");
        await ctx.wait(400);
      },
    },
    {
      pending: "Reading…",
      caption: () => (state.word.length > 1 ? "p[1] adds 1 to the address and reads the byte there" : "p[1] lands on the end marker, since the word has one letter"),
      button: "Start over",
      async enter(ctx) {
        light("read");
        const vals = values();
        panel.innerHTML = `${memLabel()}${gridHtml(vals.length, 0)}
          <div class="ptr-box"><span class="ptr-name">p</span><span>at 0x2000, holds <b>${addr(0)}</b></span></div>`;
        await ctx.wait(400);
        cell(0).classList.remove("ptr");
        cell(1).classList.add("ptr");
        panel.insertAdjacentHTML("beforeend", detail(`p + 1 = <b>${addr(1)}</b>, which holds <b>0x${hx(vals[1])}</b>, the ${vals[1] === 0 ? "end marker" : `letter <b>${charOf(vals[1])}</b>`}`));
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
    `<div class="lat-row ${hit ? "hit" : "miss"} reveal"><span class="lab">${name}</span><span class="res">${svg(hit ? "check" : "x")}${hit ? "has it" : "miss"}</span><span class="ns">+${ns} ns</span></div>`;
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
      caption: "The CPU wants the byte a[0]. The closer its copy, the faster the read",
      button: "Read a[0]",
      enter() {
        light(null);
        flow.active("cpu");
        panel.innerHTML = `${label("Where a byte can live")}
          <div class="levels">
            <div><span class="lab">registers</span><span>a few hundred bytes, inside the CPU</span><span class="ns">~0.3 ns</span></div>
            <div><span class="lab">L1</span><span>64 KB per core</span><span class="ns">~1 ns</span></div>
            <div><span class="lab">L2</span><span>about 1 MB per core</span><span class="ns">~4 ns</span></div>
            <div><span class="lab">RAM</span><span>8 to 64 GB, outside the CPU</span><span class="ns">~100 ns</span></div>
          </div>`;
      },
    },
    {
      pending: "Looking for a[0]…",
      caption: "Not in L1, not in L2, so the read goes all the way out to RAM",
      button: "Bring it back",
      async enter(ctx) {
        light("miss");
        flow.active("cpu");
        panel.innerHTML = `${label("Read a[0]", total(0))}<div class="lat-rows"></div>`;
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
      pending: "Copying the line…",
      caption: "RAM sends 64 bytes at once, a cache line. L2 and L1 keep a copy",
      button: "Read a[1]",
      async enter(ctx) {
        light("line");
        flow.active("ram");
        panel.innerHTML = `${label("One cache line", " <b>a[0] to a[63]</b>")}${lineHtml(true)}`;
        await flow.move(ctx, "ram", "l2", "64 bytes");
        flow.active("l2");
        await flow.move(ctx, "l2", "l1", "64 bytes");
        flow.active("l1");
        await flow.move(ctx, "l1", "cpu", "a[0]", "ok");
        flow.active("cpu");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}a[0] arrived after about ${MISS} ns</div>`);
      },
    },
    {
      pending: "Looking for a[1]…",
      caption: "a[1] came in the same line, so L1 already has it",
      button: "Read the whole array",
      async enter(ctx) {
        light("hit");
        flow.active("cpu");
        panel.innerHTML = `${label("Read a[1]", total(0))}<div class="lat-rows"></div>`;
        const rows = panel.querySelector<HTMLElement>(".lat-rows")!;
        await flow.move(ctx, "cpu", "l1", "a[1]?");
        flow.active("l1");
        rows.insertAdjacentHTML("beforeend", row("L1", true, LEVELS[0].ns));
        setTotal(LEVELS[0].ns);
        await flow.move(ctx, "l1", "cpu", "a[1]", "ok");
        flow.active("cpu");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div style="margin-top:20px">${label("One read")}${bars([
            { k: "a[0] miss", ns: MISS, text: `${MISS} ns` },
            { k: "a[1] hit", ns: LEVELS[0].ns, text: `${LEVELS[0].ns} ns` },
          ])}</div>`,
        );
        await ctx.wait(900);
      },
    },
    {
      pending: "Adding it up…",
      caption: "In order, only 1 read in 64 misses. In random order, almost every read does",
      button: "Start over",
      async enter(ctx) {
        light(["walk", "random"]);
        flow.active(null);
        const ms = (ns: number) => `${Math.round(ns * 10) / 10} ms`;
        panel.innerHTML = `${label("Sum 1 million bytes")}${bars([
          { k: "in order", ns: IN_ORDER, text: ms(IN_ORDER) },
          { k: "random", ns: MISS, text: `~${ms(MISS)}` },
        ])}
          <p class="byte-detail reveal" style="--d:900ms">Same bytes, same work. Only the order changed, and it's about ${Math.round(MISS / IN_ORDER)}× slower</p>`;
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
    ramNote.textContent = on ? "" : "no power";
    input.disabled = !on;
    saveWrap.toggleAttribute("disabled", !on || !ram || ram === disk);
    loadWrap.toggleAttribute("disabled", !on || disk === null || ram === disk);

    if (!on) statusHtml(status, "bad", disk !== null ? "RAM is wiped. The disk still has note.txt" : "RAM is wiped, and the note was never saved");
    else if (!ram && disk !== null && wiped) statusHtml(status, "warn", "RAM starts empty. Load the file to get the note back");
    else if (!ram) statusHtml(status, "", "Write a note. It goes into RAM");
    else if (ram === disk) statusHtml(status, "ok", "RAM and the disk hold the same note");
    else statusHtml(status, "warn", "Only in RAM. Save it, then cut the power");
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
    browser: { name: "Browser", blocks: 6 },
    editor: { name: "Editor", blocks: 2 },
    game: { name: "Game", blocks: 8 },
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
    return { moved, victims: [...victims].map((a) => APPS[a].name).join(" and ") };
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
      statusHtml(status, "warn", `RAM was full, so ${gb(out.moved)} of ${out.victims} moved to the disk`);
      lightCode("swap", ["open", "swapout"]);
    } else {
      statusHtml(status, "ok", `${APPS[a].name} is open, all in RAM`);
      lightCode("swap", "open");
    }
  }
  function switchTo(a: AppId) {
    lastUsed[a] = ++tick;
    const back = count(swap, a);
    if (!back) {
      statusHtml(status, "ok", `${APPS[a].name} is all in RAM, so switching is instant`);
      lightCode("swap", null);
      return;
    }
    evict(back - count(ram, null), a);
    place(a, back, swap);
    statusHtml(status, "warn", `${gb(back)} came back from the disk, about 1,000× slower than RAM`);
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
    statusHtml(status, "ok", `${APPS[a].name} closed. ${gb(freed)} is free again`);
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
    ramUsed.textContent = `${gb(usedRam)} of ${gb(RAM)}`;
    swapUsed.textContent = gb(usedSwap);
    ramEl.classList.toggle("full", usedRam === RAM);
    const cur = current();
    rows.forEach((row) => {
      const a = row.dataset.app as AppId;
      const out = count(swap, a);
      row.toggleAttribute("data-active", a === cur);
      row.querySelector<HTMLElement>("[data-state]")!.textContent = !isOpen(a) ? "closed" : out ? `${gb(out)} on disk` : "in RAM";
      const openWrap = row.querySelector<HTMLElement>("[data-open]")!;
      openWrap.querySelector("button")!.textContent = isOpen(a) ? "Switch to" : "Open";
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
  statusHtml(status, "", "Open apps until RAM runs out");
  paint();
}
