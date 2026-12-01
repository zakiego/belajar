import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { addExact, doubling, errorOf, exact, nextUp, parseDecimal, parts, subExact, toDecimal, ulp, type Parts } from "./float";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const cut = (s: string, n = 24) => (s.length > n ? `${s.slice(0, n)}…` : s);

// The 64 bits split into their three fields, each in its own color.
const bitsHtml = (p: Parts, cls = "") =>
  `<p class="fp-bits ${cls}"><span class="s">${p.bits[0]}</span><span class="e">${p.bits.slice(1, 12)}</span><span class="m">${p.bits.slice(12)}</span></p>`;

// 1.xxxx: the hidden 1 plus the mantissa field, written out exactly.
const significand = (p: Parts) => toDecimal({ m: p.frac | (1n << 52n), e: -52 });

/* ---------- 01 Why 0.1 + 0.2 isn't 0.3 ---------- */
{
  const root = byId("why-flow");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (cmp: string | string[] | null, bits: string | string[] | null) => {
    lightCode("compare", cmp);
    lightCode("why-bits", bits);
  };
  const sum = 0.1 + 0.2;
  const exactSum = addExact(exact(0.1), exact(0.2));
  const below = exact(0.3);
  const above = exact(sum);
  const lower = exact(0.3 - ulp(0.3));
  // The last digits of 17 significant ones, enough to tell neighbors apart: …99999, …00004
  const tail = (e: typeof lower) => `…${Number(toDecimal(e)).toPrecision(17).slice(-5)}`;

  const layout = (x: number, title: string) => {
    const p = parts(x);
    const err = errorOf(x, parseDecimal(String(x))!);
    return `${label(title)}${bitsHtml(p)}
      <div class="compare reveal" style="--d:300ms">
        <div><span class="lab">${T.page.exponent}</span><span class="val">${p.expBits} − 1023 = ${p.expBits - 1023}</span></div>
        <div><span class="lab">${T.page.mantissa}</span><span class="val">${cut(significand(p), 22)}</span></div>
        <div><span class="lab">${T.page.stored}</span><span class="val fp-exact">${toDecimal(exact(x))}</span></div>
        <div><span class="lab">${T.page.error}</span><span class="val fp-warn">${T.why.over} ${err}</span></div>
      </div>`;
  };

  // A short stretch of the number line around 0.3: three doubles, the exact sum, and (later) 0.3 itself.
  const line = (withThree: boolean) => {
    const tick = (pos: number, text: string, cls: string, d: number) =>
      `<span class="fp-tick ${cls} reveal" style="left:${pos}%;--d:${d}ms"><b>${text}</b></span>`;
    return `<div class="fp-line">
      ${tick(10, tail(lower), "dbl", 0)}
      ${tick(45, tail(below), `dbl${withThree ? " lose" : ""}`, 120)}
      ${tick(80, tail(above), "dbl win", 240)}
      ${tick(62.5, T.why.exactMid, "mid", 600)}
      ${withThree ? tick(52, "0.3", "three", 900) : ""}
    </div>`;
  };
  const lastBit = (x: number) => parts(x).bits.at(-1);

  const steps: Step[] = [
    {
      caption: T.why.prints,
      button: T.why.store,
      enter() {
        light(["add", "equal"], null);
        panel.innerHTML = `${label(T.why.console)}<pre class="fp-console"><span class="in">&gt; 0.1 + 0.2</span>\n<span class="warn">0.30000000000000004</span>\n<span class="in">&gt; 0.1 + 0.2 === 0.3</span>\n<span class="bad">false</span></pre>`;
      },
    },
    {
      pending: T.why.converting,
      caption: T.why.repeats,
      button: T.why.cut,
      async enter(ctx) {
        light(null, null);
        const rows = doubling(1, 10);
        panel.innerHTML = `${label(T.why.binary)}<div class="fp-doubling"></div><p class="fp-binary"></p>`;
        const box = panel.querySelector<HTMLElement>(".fp-doubling")!;
        const out = panel.querySelector<HTMLElement>(".fp-binary")!;
        let digits = "";
        for (const [i, r] of rows.entries()) {
          await ctx.wait(i ? 380 : 200);
          digits += r.bit;
          const rep = i >= 5 ? " rep" : "";
          box.insertAdjacentHTML(
            "beforeend",
            `<div class="fp-drow reveal${rep}"><span>0.${r.before} × 2</span><span>= ${r.after >= 10 ? "1." + (r.after - 10) : "0." + r.after}</span><b>${r.bit}</b></div>`,
          );
          // 0.0 then 0011 again and again
          const groups = digits.slice(1).match(/.{1,4}/g) ?? [];
          out.innerHTML = `0.${digits[0]}${groups.map((g, k) => `<span class="${k ? "rep" : ""}">${g}</span>`).join(" ")}…`;
        }
      },
    },
    {
      pending: T.why.cutting,
      caption: T.why.roundedUp,
      button: T.why.store2,
      async enter(ctx) {
        light(null, ["sign", "exp", "mant", "value"]);
        panel.innerHTML = layout(0.1, T.why.layout);
        await ctx.wait(700);
      },
    },
    {
      pending: T.why.converting,
      caption: T.why.same,
      button: T.why.add,
      async enter(ctx) {
        light(null, ["exp", "value"]);
        panel.innerHTML = layout(0.2, T.why.layout2);
        await ctx.wait(700);
      },
    },
    {
      pending: T.why.adding,
      caption: T.why.midway,
      button: T.why.compare,
      async enter(ctx) {
        light("add", null);
        panel.innerHTML = `${label(T.why.exactSum)}<p class="fp-exact fp-big">${toDecimal(exactSum)}</p>
          <div style="margin-top:22px">${label(T.why.between)}${line(false)}</div>`;
        await ctx.wait(1000);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal" style="margin-top:28px">
            <div><span class="lab">${T.why.lastBit} ${lastBit(0.3)}</span><span class="val">${toDecimal(below)}</span></div>
            <div><span class="lab">${T.why.lastBit} ${lastBit(sum)}</span><span class="val fp-win">${toDecimal(above)}</span></div>
          </div>`,
        );
      },
    },
    {
      pending: T.why.comparing,
      caption: T.why.oneStep,
      button: T.why.startOver,
      async enter(ctx) {
        light(["equal", "epsilon"], null);
        const gap = toDecimal(subExact(above, below));
        panel.innerHTML = `${label(T.why.between)}${line(true)}
          <div class="compare" style="margin-top:28px">
            <div><span class="lab">${T.why.sumLabel}</span><span class="val fp-win">${cut(toDecimal(above), 21)}</span></div>
            <div><span class="lab">0.3</span><span class="val">${cut(toDecimal(below), 21)}</span></div>
            <div><span class="lab">${T.page.gap}</span><span class="val">${cut(gap, 22)} (2^-54)</span></div>
          </div>`;
        await ctx.wait(900);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="check-row bad reveal">${svg("x")}${T.why.falseLine}</div><div class="check-row ok reveal" style="--d:300ms">${svg("check")}${T.why.epsilonLine}</div>`,
        );
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Look inside a double ---------- */
{
  const input = byId("fp-input") as HTMLInputElement;
  const bitsEl = byId("fp-bits");
  const signEl = byId("fp-sign");
  const expEl = byId("fp-exp");
  const mantEl = byId("fp-mant");
  const formulaEl = byId("fp-formula");
  const storedEl = byId("fp-stored");
  const printEl = byId("fp-print");
  const status = byId("fp-status");
  const fields = [signEl, expEl, mantEl, formulaEl, storedEl, printEl];

  const setStatus = (kind: "ok" | "bad" | "warn" | "", icon: Parameters<typeof svg>[0] | null, text: string) => {
    status.className = `status ${kind === "warn" ? "fp-warn" : kind}`;
    status.innerHTML = (icon ? svg(icon) : "") + esc(text);
  };

  function paint() {
    const text = input.value.trim();
    const x = text ? Number(text) : NaN;
    if (!text || (Number.isNaN(x) && text !== "NaN")) {
      bitsEl.innerHTML = `<span class="fp-empty">${T.bits.empty}</span>`;
      fields.forEach((f) => (f.textContent = "-"));
      if (text) setStatus("bad", "x", T.bits.notNumber);
      else setStatus("", null, T.bits.empty);
      lightCode("bits", null);
      return;
    }
    const p = parts(x);
    bitsEl.innerHTML = `<span class="s">${p.bits[0]}</span><span class="e">${p.bits.slice(1, 12)}</span><span class="m">${p.bits.slice(12)}</span>`;
    signEl.textContent = `${p.sign} → ${p.sign ? "−" : "+"}`;
    const special = p.kind === "infinity" || p.kind === "nan";
    const e = p.kind === "subnormal" || p.kind === "zero" ? -1022 : p.expBits - 1023;
    expEl.textContent = special
      ? `${p.expBits} (${T.bits.special})`
      : p.kind === "normal"
        ? `${p.expBits} − 1023 = ${e}`
        : p.kind === "subnormal"
          ? `0 → ${e}`
          : "0";
    const fracText = cut(toDecimal({ m: p.frac, e: -52 }), 18);
    mantEl.textContent =
      p.kind === "normal" ? `1 + ${fracText} (${T.bits.hidden})` : p.kind === "subnormal" ? `0 + ${fracText} (${T.bits.noHidden})` : p.kind === "nan" ? `0x${p.frac.toString(16)}` : "0";
    if (special) {
      formulaEl.textContent = String(x);
      storedEl.textContent = String(x);
    } else {
      const sig = p.kind === "normal" ? significand(p) : toDecimal({ m: p.frac, e: -52 });
      formulaEl.textContent = `${p.sign ? "−" : "+"}${cut(sig, 18)} × 2^${e}`;
      storedEl.textContent = cut(toDecimal(exact(x)), 120);
    }
    printEl.textContent = Object.is(x, -0) ? "-0" : String(x);

    const typed = parseDecimal(text);
    if (p.kind === "nan") setStatus("warn", "warning", T.bits.nan);
    else if (p.kind === "infinity") setStatus("warn", "warning", T.bits.inf);
    else if (p.kind === "zero") setStatus("ok", "check", T.bits.zero);
    else if (p.kind === "subnormal") setStatus("warn", "warning", T.bits.sub);
    else {
      const err = typed ? errorOf(x, typed) : "0";
      if (err === "0") setStatus("ok", "check", T.bits.exact);
      else setStatus("warn", "warning", T.bits.off(err));
    }
    lightCode("bits", special ? ["bits", "exp"] : ["bits", "sign", "exp", "mant", "value"]);
  }

  input.addEventListener("input", () => {
    paint();
    flash(storedEl);
  });
  document.querySelectorAll<HTMLElement>("#bits [data-try]").forEach((b) =>
    b.addEventListener("action", () => {
      input.value = b.dataset.try!;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  );
  paint();
}

/* ---------- 03 The gaps grow ---------- */
{
  const slider = byId("gap-slider");
  const now = byId("gap-now");
  const ruler = byId("gap-ruler");
  const xEl = byId("gap-x");
  const nextEl = byId("gap-next");
  const gapEl = byId("gap-gap");
  const plusEl = byId("gap-plus");
  const status = byId("gap-status");
  const SPAN = 8;
  const W = 400;
  const PAD = 8;
  const at = (k: number) => PAD + (k / SPAN) * (W - 2 * PAD);
  let last = "";

  function paint(p: number) {
    const x = 2 ** p;
    const g = ulp(x);
    now.innerHTML = `2<sup>${p}</sup>`;
    xEl.textContent = String(x);
    nextEl.textContent = String(nextUp(x));
    gapEl.textContent = String(g);
    const plus = x + 1;
    plusEl.innerHTML = `${esc(String(plus))}${plus === x ? ` <span class="fp-bad">=== x</span>` : ""}`;

    let marks = `<line class="axis" x1="${PAD}" x2="${W - PAD}" y1="32" y2="32" />`;
    if (SPAN / g > 64) {
      marks += `<rect class="dense" x="${PAD}" y="14" width="${W - 2 * PAD}" height="16" rx="2" /><text x="${W / 2}" y="25" text-anchor="middle">${esc(T.gaps.tooDense)}</text>`;
    } else {
      for (let v = 0; v <= SPAN; v += g) marks += `<line class="dbl" x1="${at(v)}" x2="${at(v)}" y1="12" y2="32" />`;
    }
    for (let k = 0; k <= SPAN; k++) {
      const fits = g <= 1 || k % g === 0;
      marks += `<line class="int ${fits ? "ok" : "bad"}" x1="${at(k)}" x2="${at(k)}" y1="32" y2="${fits ? 48 : 54}" />`;
      if (!fits) marks += `<circle class="bad" cx="${at(k)}" cy="58" r="2.5" />`;
    }
    ruler.innerHTML = marks;

    const kind = g < 1 ? "fine" : g === 1 ? "one" : "lost";
    if (kind === "lost") {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${esc(T.gaps.lost(String(g)))}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${esc(kind === "one" ? T.gaps.exactOne : T.gaps.fine(String(g)))}`;
    }
    if (kind !== last) {
      lightCode("gaps", kind);
      last = kind;
    }
  }

  slider.addEventListener("valuechange", (e) => paint(Number((e as CustomEvent<{ value: number }>).detail.value)));
  paint(0);
}
