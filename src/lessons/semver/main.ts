import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, label } from "../../kit/util";
import { PACKAGES, check, fmt, maxSatisfying, parse, parseRange, showComparator, showRange, type Pkg, type Range } from "./range";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${text}</div>`;

// One published version, in or out of a range, with the reason when it's out.
function versionRow(v: string, range: Range | null, picked: string | null, extra = "") {
  if (!range) return `<div class="sv-row"><i></i><span class="sv-v">${v}</span><span class="sv-why"></span></div>`;
  const verdict = check(parse(v)!, range);
  const why = verdict.ok ? (v === picked ? T.bump.installed : "") : verdict.failed ? T.range.fails(showComparator(verdict.failed)) : T.range.pre;
  return `<div class="sv-row ${verdict.ok ? "ok" : "bad"}${v === picked ? " picked" : ""}${extra}">${svg(verdict.ok ? "check" : "x")}<span class="sv-v">${v}</span><span class="sv-why">${esc(why)}</span></div>`;
}

/* ---------- 01 Three numbers, three promises ---------- */
{
  const root = byId("flow-bump");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const display = byId("sv-version");
  const B = T.bump;
  const PARTS = ["major", "minor", "patch"] as const;
  const PUBLISHED = ["1.4.2", "1.4.3", "1.5.0", "2.0.0"];
  let current = "";
  const light = (tag: string | string[] | null) => {
    lightCode("lib", tag);
    lightCode("resolve", tag);
  };

  // Shows `version`. Parts that changed roll in, `hot` parts get the accent.
  function show(version: string, hot: (typeof PARTS)[number][] = []) {
    const next = version.split(".");
    const prev = current.split(".");
    PARTS.forEach((p, k) => {
      const box = display.querySelector<HTMLElement>(`[data-part="${p}"]`)!;
      const num = box.querySelector<HTMLElement>(".sv-num")!;
      if (next[k] !== prev[k]) num.innerHTML = `<span class="${current ? "roll" : ""}">${next[k]}</span>`;
      box.toggleAttribute("data-hot", hot.includes(p));
    });
    current = version;
  }
  const entry = (version: string, text: string) =>
    `${label(B.changelog)}<div class="compare" style="margin-top:0"><div><span class="lab">${version}</span><span class="val">${esc(text)}</span></div></div>`;
  const rangeView = (text: string) => {
    const r = parseRange(text)!;
    const picked = fmt(maxSatisfying(PUBLISHED, r)!);
    return {
      picked,
      html: `${label(`${text} ${B.rangeMeans}`, ` <b>${showRange(r)}</b>`)}<div class="sv-list">${PUBLISHED.map((v) => versionRow(v, r, picked)).join("")}</div>`,
    };
  };

  const steps: Step[] = [
    {
      caption: B.start,
      button: B.fixBug,
      enter() {
        light(null);
        show("1.4.2");
        panel.innerHTML = `<div class="compare" style="margin-top:0">
          <div><span class="lab">MAJOR</span><span class="val">${B.majorMeans}</span></div>
          <div><span class="lab">MINOR</span><span class="val">${B.minorMeans}</span></div>
          <div><span class="lab">PATCH</span><span class="val">${B.patchMeans}</span></div>
        </div>`;
      },
    },
    {
      caption: B.patch,
      button: B.addFn,
      async enter(ctx) {
        light("patch");
        show("1.4.3", ["patch"]);
        panel.innerHTML = `${entry("1.4.3", B.fixEntry)}${row(true, B.safe)}`;
        await ctx.wait(500);
      },
    },
    {
      caption: B.minor,
      button: B.rename,
      async enter(ctx) {
        light(["patch", "minor"]);
        show("1.5.0", ["minor", "patch"]);
        panel.innerHTML = `${entry("1.5.0", B.newEntry)}${row(true, B.stillWorks)}`;
        await ctx.wait(500);
      },
    },
    {
      caption: B.major,
      button: B.caretBtn,
      async enter(ctx) {
        light(["patch", "minor", "major"]);
        show("2.0.0", ["major", "minor", "patch"]);
        panel.innerHTML = `${entry("2.0.0", B.breakEntry)}${row(false, B.breaks)}`;
        await ctx.wait(500);
      },
    },
    {
      caption: B.caret,
      button: B.tildeBtn,
      async enter(ctx) {
        light(["caret", "pick"]);
        const v = rangeView("^1.4.2");
        show(v.picked);
        panel.innerHTML = `<div class="reveal">${v.html}</div>`;
        await ctx.wait(500);
      },
    },
    {
      caption: B.tilde,
      button: B.startOver,
      async enter(ctx) {
        light(["tilde", "pick"]);
        const v = rangeView("~1.4.2");
        show(v.picked);
        panel.innerHTML = `<div class="reveal">${v.html}</div>`;
        await ctx.wait(500);
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      // Start over rolls the numbers back without animating from a blank
      if (i === 0) current = "";
    },
  }).go(0);
}

/* ---------- 02 Test a range ---------- */
{
  const input = byId("sv-input") as HTMLInputElement;
  const listEl = byId("sv-list");
  const meansEl = byId("sv-means");
  const countEl = byId("sv-count");
  const status = byId("sv-status");
  const R = T.range;
  let pkg: Pkg = "tiny-date";

  // Which parts of range.js the typed range goes through.
  function tagsFor(text: string, range: Range, preRejected: boolean) {
    const tags = ["and"];
    if (text.includes("||")) tags.push("or");
    for (const m of text.matchAll(/\^\s*v?(\d+|[xX*])(?:\.(\d+|[xX*]))?/g)) {
      const major = Number(m[1]);
      const minor = m[2] === undefined ? NaN : Number(m[2]);
      tags.push(major > 0 || Number.isNaN(major) || Number.isNaN(minor) ? "caret" : minor > 0 ? "caret0" : "caret00");
    }
    if (/~/.test(text)) tags.push("tilde");
    if (preRejected) tags.push("pre");
    return range.length ? tags : null;
  }

  function paint() {
    const text = input.value.trim();
    const versions = PACKAGES[pkg];
    const range = text ? parseRange(text) : null;
    if (!text || !range) {
      listEl.innerHTML = versions.map((v) => versionRow(v, null, null)).join("");
      meansEl.textContent = "";
      countEl.textContent = "";
      status.className = text ? "status bad" : "status";
      status.innerHTML = text ? `${svg("x")}${R.invalid}` : R.typeRange;
      lightCode("range", null);
      return;
    }
    const best = maxSatisfying(versions, range);
    const picked = best ? fmt(best) : null;
    const means = showRange(range);
    meansEl.textContent = means === "*" ? R.any : means;
    listEl.innerHTML = versions.map((v) => versionRow(v, range, picked)).join("");
    const n = versions.filter((v) => check(parse(v)!, range).ok).length;
    countEl.textContent = R.matches(n, versions.length);
    status.className = `status ${picked ? "ok" : "bad"}`;
    status.innerHTML = picked ? `${svg("check")}${R.installs(picked)}` : `${svg("x")}${R.none}`;
    const preRejected = versions.some((v) => {
      const verdict = check(parse(v)!, range);
      return !verdict.ok && verdict.failed === null;
    });
    lightCode("range", tagsFor(text, range, preRejected));
  }

  input.addEventListener("input", paint);
  byId("sv-pkg").addEventListener("valuechange", (e) => {
    pkg = ((e as CustomEvent<{ value: string | null }>).detail.value ?? pkg) as Pkg;
    input.placeholder = pkg === "tiny-date" ? "^1.4.2" : "^0.3.1";
    paint();
  });
  paint();
}
