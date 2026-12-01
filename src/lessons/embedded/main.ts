import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { flash, label } from "../../kit/util";
import { LIMIT, deg, rawAt, secs, tempOf, voltsAt } from "./sensor";

const OPS = {
  adc: (dur = 1100): PipeNode => ({ op: "ADC", icon: "zap", dur, color: "var(--amber)" }),
  math: (dur = 900): PipeNode => ({ op: "math", icon: "cpu", dur, color: "var(--accent)" }),
  wait: (dur = 1000): PipeNode => ({ op: "delay(1000)", icon: "cog", dur, color: "var(--muted)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const num = (n: number) => n.toLocaleString("en-US");
const pinHtml = (on: boolean) =>
  `<span class="pin-state${on ? " high" : ""}"><i></i>${on ? "HIGH" : "LOW"}<small>${on ? "5 V" : "0 V"}</small></span>`;

/* ---------- 01 The superloop ---------- */
{
  const root = byId("flow-loop");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { temp: NaN, raw: 0, hot: false };
  const light = (tag: string | string[] | null) => lightCode("loop", tag);
  const input = () => panel.querySelector("input");
  const fan = (on: boolean) => flow.node("fan").toggleAttribute("data-on", on);
  const measured = () => tempOf(state.raw);

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Pick a room temperature, then power on the board",
      button: "Power on",
      validate: () => input()!.reportValidity(),
      enter() {
        flow.active(null);
        panel.innerHTML = `${label("The room")}
          <ui-field class="field"><ui-field-label>Temperature in °C</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="number" inputmode="decimal" min="0" max="50" step="0.1" value="${Number.isNaN(state.temp) ? "" : state.temp}" placeholder="Try 24, or 31" autocomplete="off" required /></ui-input></ui-field>
          <p class="hint">The fan should run above ${LIMIT} °C</p>`;
        const el = input()!;
        el.addEventListener("input", () => (state.temp = el.valueAsNumber));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: "Booting…",
      caption: "setup() runs once and makes pin 9 an output",
      button: "Read the sensor",
      async enter(ctx) {
        light("setup");
        flow.active("chip");
        state.raw = rawAt(state.temp);
        state.hot = measured() > LIMIT;
        panel.innerHTML = `${label("Pins")}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">A0</span><span class="val">input, wired to the sensor</span></div>
            <div><span class="lab">9</span><span class="val">output, wired to the fan</span></div>
          </div>`;
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}Ready. Now loop() runs, and never stops</div>`);
      },
    },
    {
      pending: "Reading…",
      caption: "The sensor turns heat into a voltage. The chip turns that into a number",
      button: "Convert it",
      async enter(ctx) {
        light("read");
        flow.active("sensor");
        const volts = voltsAt(state.temp);
        panel.innerHTML = `${label("Sensor")}<p class="mono" style="margin:0">${deg(state.temp)} <span style="color:var(--muted)">→</span> ${volts.toFixed(3)} V</p>`;
        await flow.move(ctx, "sensor", "chip", `${volts.toFixed(2)} V`);
        flow.active("chip");
        const p = pipe([{ k: "voltage", v: `${volts.toFixed(3)} V` }, OPS.adc(), { k: "analogRead", v: String(state.raw) }]);
        panel.innerHTML = `${label("analogRead(A0)")}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<p class="hint reveal">A 10-bit ADC splits 0 to 5 V into 1,024 steps, so you get 0 to 1023</p>`);
      },
    },
    {
      pending: "Converting…",
      caption: "Two lines of math turn the number back into degrees",
      button: "Decide",
      async enter(ctx) {
        light("convert");
        flow.active("chip");
        const p = pipe([{ k: "raw", v: String(state.raw) }, OPS.math(), { k: "temp", v: deg(measured()) }]);
        panel.innerHTML = `${label("Convert")}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<p class="hint reveal">Close, not exact. One ADC step is about 0.5 °C</p>`);
      },
    },
    {
      caption: () =>
        state.hot ? `${deg(measured())} is above ${LIMIT} °C, so the fan should run` : `${deg(measured())} isn't above ${LIMIT} °C, so the fan stays off`,
      button: "Write the pin",
      async enter(ctx) {
        light("decide");
        flow.active("chip");
        panel.innerHTML = `${label("Decide")}
          <div class="compare" style="margin-top:0">
            <div><span class="lab">temp</span><span class="val">${deg(measured())}</span></div>
            <div><span class="lab">limit</span><span class="val">${deg(LIMIT)}</span></div>
          </div>`;
        await ctx.wait(500);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="check-row ${state.hot ? "ok" : ""} reveal">${svg(state.hot ? "check" : "x")}hot = ${state.hot}</div>`,
        );
      },
    },
    {
      pending: "Writing…",
      caption: () => (state.hot ? "Pin 9 goes HIGH, 5 volts flow, and the fan spins" : "Pin 9 stays LOW at 0 volts, so the fan stays still"),
      button: "Wait for the next pass",
      async enter(ctx) {
        light("write");
        flow.active("chip");
        panel.innerHTML = `${label("digitalWrite(9)")}<div class="pin-row">${pinHtml(false)}</div>`;
        await flow.move(ctx, "chip", "fan", state.hot ? "HIGH" : "LOW", state.hot ? "ok" : "");
        flow.active("fan");
        fan(state.hot);
        panel.querySelector(".pin-row")!.innerHTML = pinHtml(state.hot);
        flash(panel.querySelector(".pin-state"));
        panel.insertAdjacentHTML("beforeend", `<p class="hint reveal">A pin is a wire the code can switch between 0 V and 5 V. That's all a GPIO is</p>`);
      },
    },
    {
      pending: "Waiting…",
      caption: "Then it waits a second and does it all again, forever",
      button: "Start over",
      async enter(ctx) {
        light(["delay", "loop"]);
        flow.active("chip");
        const p = pipe([{ k: "pass", v: "1" }, OPS.wait(), { k: "pass", v: "2" }]);
        panel.innerHTML = `${label("The superloop")}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<p class="hint reveal">No operating system, no other apps. Just this loop, 86,400 times a day</p>`);
      },
    },
  ];
  r = runner(root, steps, {
    scene(i) {
      if (i < 5) fan(false);
      if (i === 0) light(null);
    },
  });
  r.go(0);
}

/* ---------- 02 Threshold ---------- */
{
  const slider = byId("temp-slider");
  const track = byId("temp-track");
  const now = byId("temp-now");
  const rawEl = byId("b-raw");
  const pinEl = byId("b-pin");
  const fanEl = byId("b-fan");
  const fanText = byId("b-fan-text");
  const ruleInput = byId("rule-input");
  const readWrap = byId("read-wrap");
  const strip = byId("strip");
  const MIN = 16;
  const MAX = 36;
  const GAP = 1;
  const at = (t: number) => `${((t - MIN) / (MAX - MIN)) * 100}%`;
  let temp = 20;
  let rule: "single" | "gap" = "single";
  let on = false;

  const next = (t: number, was: boolean) => (rule === "single" ? t > LIMIT : t > LIMIT + GAP ? true : t < LIMIT - GAP ? false : was);
  const tags = (t: number) =>
    rule === "single" ? [t > LIMIT ? "s-on" : "s-off", "write"] : [t > LIMIT + GAP ? "g-on" : t < LIMIT - GAP ? "g-off" : "g-keep", "write"];

  function clearStrip() {
    strip.innerHTML = `<p class="hint" style="margin:0">Real sensors wobble a little. Read this one 12 times, once a second</p>`;
  }

  function paint() {
    const was = on;
    on = next(temp, on);
    now.innerHTML = `${temp.toFixed(1)} <small>°C</small>`;
    track.style.setProperty("--lo", at(rule === "single" ? LIMIT : LIMIT - GAP));
    track.style.setProperty("--hi", at(rule === "single" ? LIMIT : LIMIT + GAP));
    rawEl.textContent = String(rawAt(temp));
    pinEl.innerHTML = pinHtml(on);
    fanEl.toggleAttribute("data-on", on);
    fanText.textContent = on ? "on" : "off";
    if (on !== was) flash(pinEl.querySelector(".pin-state"));
    lightCode("rule", tags(temp));
  }

  function readings() {
    let pin = on;
    let flips = 0;
    const cells: string[] = [];
    for (let k = 0; k < 12; k++) {
      const t = temp + (Math.random() - 0.5) * 1.2;
      const nextPin = next(t, pin);
      if (nextPin !== pin) flips++;
      pin = nextPin;
      cells.push(`<span class="cell${pin ? " high" : ""} reveal" style="--d:${k * 120}ms" title="${t.toFixed(1)} °C">${pin ? "H" : "L"}</span>`);
    }
    const ok = flips <= 1;
    strip.innerHTML = `${label("Pin 9, second by second")}<div class="cells">${cells.join("")}</div>
      <div class="status ${ok ? "ok" : "bad"} reveal" style="--d:${12 * 120 + 200}ms;margin-top:14px">${svg(ok ? "check" : "x")}${
        flips === 0 ? "The fan never switched" : flips === 1 ? "The fan switched once" : `The fan switched ${flips} times in 12 seconds`
      }</div>`;
  }

  slider.addEventListener("valuechange", (e) => {
    temp = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
    clearStrip();
  });
  ruleInput.addEventListener("valuechange", (e) => {
    rule = ((e as CustomEvent<{ value: string | null }>).detail.value ?? rule) as typeof rule;
    paint();
    clearStrip();
  });
  readWrap.addEventListener("action", readings);
  clearStrip();
  paint();
}

/* ---------- 03 Polling vs interrupt ---------- */
{
  const listenInput = byId("listen-input");
  const pressInput = byId("press-input");
  const slider = byId("press-slider");
  const now = byId("press-now");
  const timeline = byId("timeline");
  const status = byId("irq-status");
  const count = byId("irq-count");
  const SPAN = 4;
  const LEN = { tap: 0.15, hold: 1.2 } as const;
  const CHECKS = [0, 1, 2, 3, 4];
  const pct = (s: number) => `${(s / SPAN) * 100}%`;
  let mode: "poll" | "irq" = "poll";
  let press: keyof typeof LEN = "tap";
  let start = 0.4;
  let prev: boolean | null = null;

  function paint() {
    const end = start + LEN[press];
    const check = CHECKS.find((c) => c >= start && c <= end);
    const hit = mode === "irq" ? start : check;
    const caught = hit !== undefined;
    const caughtAt = hit ?? 0;
    now.innerHTML = `${start.toFixed(2)} <small>s</small>`;

    timeline.dataset.mode = mode;
    timeline.innerHTML = `
      ${mode === "irq" ? `<span class="tl-watch"></span>` : CHECKS.map((c) => `<span class="tl-check${c === check ? " hit" : ""}" style="left:${pct(c)}"></span>`).join("")}
      <span class="tl-press${caught ? "" : " missed"}" style="left:${pct(start)};width:${pct(Math.min(LEN[press], SPAN - start))}"></span>
      ${caught ? `<span class="tl-catch" style="left:${pct(caughtAt)}"></span>` : ""}`;

    status.className = `status ${caught ? "ok" : "bad"}`;
    status.innerHTML = !caught
      ? `${svg("x")}Missed. The loop was inside delay() the whole time`
      : mode === "irq"
        ? `${svg("check")}Caught at ${secs(caughtAt * 1000)}, within microseconds`
        : `${svg("check")}Caught at ${secs(caughtAt * 1000)}, ${secs((caughtAt - start) * 1000)} late`;
    count.textContent = `presses = ${caught ? 1 : 0}`;
    if (prev !== null && prev !== caught) flash(count);
    prev = caught;

    lightCode("polling", mode === "poll" ? (caught ? ["p-read", "p-hit"] : ["p-busy"]) : null);
    lightCode("interrupt", mode === "irq" ? ["i-attach", "i-isr"] : null);
  }

  listenInput.addEventListener("valuechange", (e) => {
    mode = ((e as CustomEvent<{ value: string | null }>).detail.value ?? mode) as typeof mode;
    paint();
  });
  pressInput.addEventListener("valuechange", (e) => {
    press = ((e as CustomEvent<{ value: string | null }>).detail.value ?? press) as typeof press;
    paint();
  });
  slider.addEventListener("valuechange", (e) => {
    start = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}

/* ---------- 04 Tiny memory ---------- */
{
  const slider = byId("keep-slider");
  const now = byId("keep-now");
  const ram = byId("ram");
  const arrBytes = byId("arr-bytes");
  const out = byId("build-out");
  const status = byId("ram-status");
  const RAM = 2048;
  const CORE = 220;
  const STACK = 300;
  let n = 0;

  function paint() {
    const arr = n * 4;
    const globals = CORE + arr;
    const used = Math.round((globals / RAM) * 100);
    const tooBig = globals > RAM;
    const crash = !tooBig && globals + STACK > RAM;
    const low = !tooBig && !crash && used >= 75;

    now.innerHTML = `${n} <small>readings</small>`;
    arrBytes.textContent = `${num(arr)} B`;
    ram.style.setProperty("--core", String(CORE / RAM));
    ram.style.setProperty("--used", String(Math.min(1, globals / RAM)));
    ram.style.setProperty("--stack", String(STACK / RAM));
    ram.classList.toggle("bad", tooBig || crash);

    out.innerHTML = tooBig
      ? `<span class="err">error: data section exceeds available space in board</span>`
      : `Global variables use ${num(globals)} bytes (${used}%) of dynamic memory, leaving ${num(RAM - globals)} bytes for local variables. Maximum is ${num(RAM)} bytes.${
          low ? `<br /><span class="warn">Low memory available, stability problems may occur.</span>` : ""
        }`;

    status.className = `status ${tooBig || crash ? "bad" : "ok"}`;
    status.innerHTML = tooBig
      ? `${svg("x")}Won't even compile. There's no room`
      : crash
        ? `${svg("x")}Compiles, then the stack runs into history and the chip resets`
        : `${svg("check")}Fits, with ${num(RAM - globals - STACK)} bytes to spare`;

    lightCode("ram", n === 0 ? null : tooBig || crash ? ["array", "crash"] : ["array", "store"]);
  }

  slider.addEventListener("valuechange", (e) => {
    n = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}
