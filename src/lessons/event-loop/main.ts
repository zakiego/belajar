import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";

const byId = (id: string) => document.getElementById(id)!;

/* ---------- 01 Four lines, step by step ---------- */
{
  const root = byId("flow-order");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (tag: string | null) => lightCode("order", tag);

  type Snap = { stack: string[]; micro: string[]; tasks: string[]; web: string[]; out: string[] };
  const S = (p: Partial<Snap>): Snap => ({ stack: [], micro: [], tasks: [], web: [], out: [], ...p });
  // What each lane holds once a step is done
  const snaps: Snap[] = [
    S({}),
    S({ stack: ["main script"], out: ["A"] }),
    S({ stack: ["main script"], tasks: ['log("D")'], out: ["A"] }),
    S({ stack: ["main script"], micro: ['log("C")'], tasks: ['log("D")'], out: ["A"] }),
    S({ micro: ['log("C")'], tasks: ['log("D")'], out: ["A", "B"] }),
    S({ tasks: ['log("D")'], out: ["A", "B", "C"] }),
    S({ out: ["A", "B", "C", "D"] }),
  ];

  const chips = (items: string[]) =>
    items.length ? items.map((t) => `<span class="el-chip">${esc(t)}</span>`).join("") : `<span class="el-empty">empty</span>`;
  // fresh: the newest console line rises in
  function render(s: Snap, fresh = false) {
    const lines = s.out.map((t, k) => `<span class="${fresh && k === s.out.length - 1 ? "reveal" : ""}"><i>&gt;</i> ${t}</span>`).join("");
    panel.innerHTML = `<div class="compare el-lanes">
        <div><span class="lab">call stack</span><span class="el-chips">${chips(s.stack)}</span></div>
        <div><span class="lab">microtasks</span><span class="el-chips">${chips(s.micro)}</span></div>
        <div><span class="lab">task queue</span><span class="el-chips">${chips(s.tasks)}</span></div>
        <div><span class="lab">web apis</span><span class="el-chips">${chips(s.web)}</span></div>
      </div>
      <div class="el-console-wrap">${label("Console")}<pre class="el-console">${lines || `<span class="el-empty">Nothing yet</span>`}</pre></div>`;
  }

  const steps: Step[] = [
    {
      caption: "Four logs. Guess the order, then step through it",
      button: "Run line 1",
      enter() {
        light(null);
        flow.active(null);
        render(snaps[0]);
      },
    },
    {
      caption: "console.log runs on the call stack right away",
      button: "Run setTimeout",
      enter() {
        light("a");
        flow.active("stack");
        render(snaps[1], true);
      },
    },
    {
      pending: "Starting a timer…",
      caption: "The timer fires, and its callback waits in the task queue",
      button: "Run Promise.then",
      async enter(ctx) {
        light("timeout");
        flow.active("stack");
        render(snaps[1]);
        await flow.move(ctx, "stack", "web", "timer 0 ms");
        flow.active("web");
        render({ ...snaps[1], web: ["timer 0 ms"] });
        await flow.move(ctx, "web", "tasks", 'log("D")', "token");
        flow.active("tasks");
        render(snaps[2]);
      },
    },
    {
      pending: "Queueing…",
      caption: "The .then callback goes to the microtask queue",
      button: "Run the last line",
      async enter(ctx) {
        light("then");
        flow.active("stack");
        render(snaps[2]);
        await flow.move(ctx, "stack", "micro", 'log("C")', "token");
        flow.active("micro");
        render(snaps[3]);
      },
    },
    {
      caption: "B prints. The script ends and the call stack is empty",
      button: "Run microtasks",
      enter() {
        light("b");
        flow.active("stack");
        render(snaps[4], true);
      },
    },
    {
      pending: "Running microtasks…",
      caption: "Stack empty, so every microtask runs first",
      button: "Run one task",
      async enter(ctx) {
        light("c");
        flow.active("micro");
        render(snaps[4]);
        await flow.move(ctx, "micro", "stack", 'log("C")', "token");
        flow.active("stack");
        render(snaps[5], true);
      },
    },
    {
      pending: "Running a task…",
      caption: "No microtasks left, so one task gets its turn",
      button: "Start over",
      async enter(ctx) {
        light("d");
        flow.active("tasks");
        render(snaps[5]);
        await flow.move(ctx, "tasks", "stack", 'log("D")', "token");
        flow.active("stack");
        render(snaps[6], true);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Guess the order ---------- */
{
  type Variant = "basics" | "await" | "nested" | "timers";
  type Log = (s: string) => void;
  // The same snippets as code.ts, run for real when the visitor presses Run it
  const SNIPPETS: Record<Variant, { letters: string[]; why: string; run: (log: Log) => void }> = {
    basics: {
      letters: ["A", "B", "C", "D"],
      why: "Plain logs first, then the microtask, then the timer's task",
      run(log) {
        log("A");
        setTimeout(() => log("B"), 0);
        Promise.resolve().then(() => log("C"));
        log("D");
      },
    },
    await: {
      letters: ["A", "B", "C", "D"],
      why: "await pauses run(). The rest of it comes back as a microtask",
      run(log) {
        async function run() {
          log("A");
          await Promise.resolve();
          log("B");
        }
        log("C");
        run();
        log("D");
      },
    },
    nested: {
      letters: ["A", "B", "C", "D", "E"],
      why: "A microtask queued by a microtask still runs before any timer",
      run(log) {
        setTimeout(() => log("A"), 0);
        Promise.resolve().then(() => {
          log("B");
          setTimeout(() => log("C"), 0);
          queueMicrotask(() => log("D"));
        });
        log("E");
      },
    },
    timers: {
      letters: ["A", "B", "C", "D"],
      why: "The microtask beats every timer, and 0 ms fires before 10 ms",
      run(log) {
        setTimeout(() => log("A"), 10);
        setTimeout(() => log("B"), 0);
        queueMicrotask(() => log("C"));
        log("D");
      },
    },
  };

  const pick = byId("guess-pick");
  const slotsEl = byId("guess-slots");
  const lettersEl = byId("guess-letters");
  const actualWrap = byId("guess-actual");
  const actualSlots = byId("guess-actual-slots");
  const why = byId("guess-why");
  const status = byId("guess-status");
  const clearWrap = byId("guess-clear");
  const runWrap = byId("guess-run");
  let variant: Variant = "basics";
  let guess: string[] = [];
  let actual: string[] | null = null;
  let seq = 0;

  const codeName = () => `guess-${variant}`;
  const slot = (letter: string | undefined, cls = "") => `<span class="el-slot ${letter ? cls : "empty"}">${letter ?? ""}</span>`;

  function runFor(v: Variant) {
    const out: string[] = [];
    SNIPPETS[v].run((s) => out.push(s));
    // every timer in the snippets fires well within 60 ms
    return new Promise<string[]>((resolve) => setTimeout(() => resolve(out), 60));
  }

  function paint() {
    const { letters } = SNIPPETS[variant];
    slotsEl.innerHTML = letters.map((_, k) => slot(guess[k], actual ? (guess[k] === actual[k] ? "ok" : "bad") : "")).join("");
    lettersEl.innerHTML = letters
      .map((l) => {
        const off = guess.includes(l) || !!actual;
        return `<ui-button data-letter="${l}"${off ? " disabled" : ""}><button type="button" class="btn btn-secondary btn-icon" aria-label="Add ${l}">${l}</button></ui-button>`;
      })
      .join("");
    clearWrap.toggleAttribute("disabled", guess.length === 0);
    runWrap.toggleAttribute("disabled", guess.length < letters.length || !!actual);
    actualWrap.hidden = !actual;
    if (actual) {
      const right = guess.filter((l, k) => l === actual![k]).length;
      actualSlots.innerHTML = actual.map((l) => slot(l, "ok")).join("");
      why.textContent = SNIPPETS[variant].why;
      const all = right === letters.length;
      status.className = `status ${all ? "ok" : "bad"}`;
      status.innerHTML = `${svg(all ? "check" : "x")}${all ? "All in the right place" : `${right} of ${letters.length} in the right place`}`;
    } else {
      status.className = "status";
      status.textContent = guess.length < letters.length ? "Tap the letters in the order they print" : "Now run it";
    }
  }

  function show(v: Variant) {
    variant = v;
    guess = [];
    actual = null;
    seq++;
    document.querySelectorAll<HTMLElement>("#guess [data-variant]").forEach((el) => (el.hidden = el.dataset.variant !== v));
    lightCode(codeName(), null);
    paint();
  }

  lettersEl.addEventListener("action", (e) => {
    const l = (e.target as HTMLElement).closest<HTMLElement>("[data-letter]")?.dataset.letter;
    if (!l || actual || guess.includes(l)) return;
    guess.push(l);
    lightCode(codeName(), l.toLowerCase());
    paint();
    if (guess.length === SNIPPETS[variant].letters.length) runWrap.querySelector("button")!.focus();
    else lettersEl.querySelector<HTMLButtonElement>("ui-button:not([disabled]) button")?.focus();
  });
  clearWrap.addEventListener("action", () => show(variant));
  runWrap.addEventListener("action", async () => {
    if (actual || guess.length < SNIPPETS[variant].letters.length) return;
    const id = ++seq;
    const out = await runFor(variant);
    if (id !== seq) return;
    actual = out;
    // light the lines that landed in the wrong place, or all of them if every one is right
    const wrong = guess.filter((l, k) => l !== out[k]);
    lightCode(codeName(), (wrong.length ? wrong : out).map((l) => l.toLowerCase()));
    paint();
  });
  pick.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value as Variant | null;
    if (v && v !== variant) show(v);
  });
  show("basics");
}

/* ---------- 03 A long loop blocks the page ---------- */
{
  const WORK_MS = 1500;
  const CHUNK_MS = 40;
  const modeEl = byId("block-mode");
  const track = byId("block-track");
  const dot = byId("block-dot");
  const framesEl = byId("block-frames");
  const clicksEl = byId("block-clicks");
  const waitEl = byId("block-wait");
  const status = byId("block-status");
  const runWrap = byId("block-run");
  const clickWrap = byId("block-click");
  let mode: "sync" | "chunks" = "sync";
  let running = false;
  let clicked = false;
  let clicks = 0;
  let longest = 0;

  const tags = () => [...(mode === "sync" ? ["sync"] : ["chunks", "yield"]), ...(clicked ? ["click"] : [])];
  const work = (ms: number) => {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      // busy on purpose: this is the blocking loop the demo is about
    }
  };
  const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));
  const place = (p: number) => {
    const room = track.clientWidth - dot.offsetWidth - 12;
    dot.style.transform = `translateX(${Math.max(0, room * Math.min(1, p))}px)`;
  };

  function idleStatus() {
    status.className = "status";
    status.textContent = "Start it, then press Click me while it works";
  }

  async function start() {
    if (running) return;
    running = true;
    clicks = 0;
    longest = 0;
    clicked = false;
    clicksEl.textContent = "0";
    waitEl.textContent = "0 ms";
    framesEl.textContent = "0";
    place(0);
    runWrap.toggleAttribute("disabled", true);
    status.className = "status";
    status.textContent = "Working…";
    lightCode("block", tags());

    // let "Working…" paint before the loop takes the thread
    await nextFrame();
    await nextFrame();
    const begin = performance.now();
    let frames = 0;
    let done = false;
    const tick = (now: number) => {
      if (done) return;
      frames++;
      framesEl.textContent = String(frames);
      place((now - begin) / WORK_MS);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    if (mode === "sync") {
      work(WORK_MS);
    } else {
      const end = begin + WORK_MS;
      while (performance.now() < end) {
        work(Math.min(CHUNK_MS, end - performance.now()));
        await new Promise((r) => setTimeout(r));
      }
    }
    done = true;
    place(1);
    // let queued clicks run before the summary
    await new Promise((r) => setTimeout(r));
    running = false;
    runWrap.toggleAttribute("disabled", false);
    const smooth = frames > 20;
    status.className = `status ${smooth ? "ok" : "bad"}`;
    status.innerHTML = smooth
      ? `${svg("check")}${frames} frames painted while it worked`
      : `${svg("x")}${frames === 1 ? "1 frame" : `${frames} frames`} in 1.5 s. The page froze`;
  }

  runWrap.addEventListener("action", start);
  clickWrap.querySelector("button")!.addEventListener("click", (e) => {
    // timeStamp is when you clicked; now is when the handler finally ran
    const waited = Math.max(0, Math.round(performance.now() - e.timeStamp));
    clicks++;
    longest = Math.max(longest, waited);
    clicked = true;
    clicksEl.textContent = String(clicks);
    waitEl.textContent = `${longest.toLocaleString("en-US")} ms`;
    flash(clicksEl);
    lightCode("block", tags());
  });
  modeEl.addEventListener("valuechange", (e) => {
    const v = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (v !== "sync" && v !== "chunks") return;
    mode = v;
    if (!running) lightCode("block", tags());
  });
  idleStatus();
}
