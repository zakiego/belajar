import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label, short } from "../../kit/util";
import { ChainedTable, HASHES, WORDS, collider, fnv1a, spread, type HashName } from "./table";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;
const FIELD_ATTRS = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" autocomplete="off" autocapitalize="off" spellcheck="false"`;

type Marks = { lit?: number | null; fresh?: string | null; hit?: string | null };

// One row per bucket: its index, then the keys chained in it.
function bucketsHtml(buckets: string[][], m: Marks = {}) {
  const cols = buckets.length <= 8 ? 1 : buckets.length <= 16 ? 2 : 4;
  const rows = buckets
    .map((chain, i) => {
      const keys = chain
        .map((k, j) => `${j ? `<span class="ht-link" aria-hidden="true">→</span>` : ""}<span class="ht-key${k === m.fresh ? " fresh" : ""}${k === m.hit ? " hit" : ""}">${esc(k)}</span>`)
        .join("");
      return `<div class="ht-bucket"${i === m.lit ? " data-lit" : ""}><span class="ht-idx">${i}</span><span class="ht-chain">${keys}</span></div>`;
    })
    .join("");
  return `<div class="ht-grid" style="--cols:${cols}">${rows}</div>`;
}

/* ---------- 01 Hash, store, collide, look up ---------- */
{
  const root = byId("flow-hash");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const SIZE = 8;
  const F = T.flow;
  const state = { raw: "", key: "", other: "", bucket: 0 };
  const light = (tag: string | string[] | null) => {
    lightCode("hash", tag);
    lightCode("table", tag);
  };
  const input = () => panel.querySelector("input");
  const row = (ok: boolean, text: string, icon: IconName = ok ? "check" : "x") =>
    `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;
  const table = (keys: string[], m: Marks = {}) => {
    const buckets: string[][] = Array.from({ length: SIZE }, () => []);
    for (const k of keys) buckets[fnv1a(k) % SIZE].push(k);
    return bucketsHtml(buckets, m);
  };
  // key → FNV-1a → number, then the % that picks the bucket.
  const hashBlock = (key: string) => {
    const h = fnv1a(key);
    const p = pipe([{ k: F.keyLabel, v: esc(short(key, 14)) }, { op: "FNV-1a", icon: "hash", dur: 1100, color: "var(--amber)" }, { k: F.hashLab, v: String(h) }]);
    const math = `<div class="compare reveal" style="--d:${p.end}ms">
      <div><span class="lab">${F.bucketLab}</span><span class="val">${h} % ${SIZE} = <b class="ht-b">${h % SIZE}</b></span></div>
    </div>`;
    return { html: p.html + math, end: p.end + 600 };
  };

  let r: Runner;
  const steps: Step[] = [
    {
      caption: F.typeKey,
      button: F.hashIt,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("key");
        panel.innerHTML = `<ui-field class="field"><ui-field-label>${F.keyLabel}</ui-field-label><ui-input><input ${FIELD_ATTRS} type="text" value="${esc(state.raw)}" placeholder="mango" maxlength="16" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.raw = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: F.hashing,
      caption: () => F.hashed(state.bucket),
      button: F.storeIt,
      async enter(ctx) {
        state.key = state.raw.trim() || state.raw;
        state.bucket = fnv1a(state.key) % SIZE;
        state.other = collider(state.key, SIZE);
        light("hash");
        flow.active("key");
        panel.innerHTML = "";
        await flow.move(ctx, "key", "hash", short(state.key, 12), "token");
        flow.active("hash");
        const b = hashBlock(state.key);
        panel.innerHTML = `${label(F.hashLab)}${b.html}`;
        await ctx.wait(b.end);
        light(["hash", "index"]);
      },
    },
    {
      pending: F.storing,
      caption: () => F.stored(state.bucket),
      button: F.addAnother,
      async enter(ctx) {
        light("put");
        flow.active("hash");
        panel.innerHTML = `${label(F.stored8)}${table([], { lit: state.bucket })}`;
        await flow.move(ctx, "hash", "buckets", `${F.bucketLab} ${state.bucket}`, "token");
        flow.active("buckets");
        panel.innerHTML = `${label(F.stored8)}${table([state.key], { lit: state.bucket, fresh: state.key })}`;
      },
    },
    {
      pending: () => F.otherKey(state.other),
      caption: () => F.collided(state.other, state.bucket),
      button: () => F.lookUp(state.other),
      async enter(ctx) {
        light("hash");
        flow.active("key");
        panel.innerHTML = "";
        await flow.move(ctx, "key", "hash", state.other, "token");
        flow.active("hash");
        const b = hashBlock(state.other);
        panel.innerHTML = `${label(F.hashLab)}${b.html}`;
        await ctx.wait(b.end);
        await flow.move(ctx, "hash", "buckets", `${F.bucketLab} ${state.bucket}`, "bad");
        flow.active("buckets");
        light(["put", "chain"]);
        panel.innerHTML = `${label(F.stored8)}${table([state.key, state.other], { lit: state.bucket, fresh: state.other })}`;
        panel.insertAdjacentHTML("beforeend", row(false, F.collision(state.bucket), "warning"));
        await ctx.wait(700);
        panel.insertAdjacentHTML("beforeend", row(true, F.chained));
      },
    },
    {
      pending: F.looking,
      caption: () => F.found(state.other, 2),
      button: F.startOver,
      async enter(ctx) {
        const { key, other, bucket } = state;
        light("get");
        flow.active("key");
        panel.innerHTML = `${label(F.stored8)}${table([key, other])}`;
        await flow.move(ctx, "key", "hash", other, "token");
        flow.active("hash");
        await flow.move(ctx, "hash", "buckets", `${F.bucketLab} ${bucket}`, "token");
        flow.active("buckets");
        panel.innerHTML = `${label(F.stored8)}${table([key, other], { lit: bucket })}`;
        panel.insertAdjacentHTML("beforeend", row(true, F.sameMath, "arrow"));
        await ctx.wait(800);
        panel.insertAdjacentHTML("beforeend", row(false, `${esc(F.compare(key, other))} ${F.no}`));
        await ctx.wait(800);
        light(["get", "found"]);
        panel.insertAdjacentHTML("beforeend", row(true, `${esc(F.compare(other, other))} ${F.yes}`));
        panel.querySelector<HTMLElement>(".ht-grid")!.outerHTML = table([key, other], { lit: bucket, hit: other });
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Load factor and resize ---------- */
{
  const START = 4;
  const MAX_KEYS = 24;
  const input = byId("load-input") as HTMLInputElement;
  const maxEl = byId("load-max");
  const bucketsEl = byId("load-buckets");
  const status = byId("load-status");
  const countEl = byId("load-count");
  const sizeEl = byId("load-size");
  const factorEl = byId("load-factor");
  const longestEl = byId("load-longest");
  const table = new ChainedTable(START);
  let maxLoad: number | null = 0.75;

  function paint(m: Marks = {}) {
    bucketsEl.innerHTML = bucketsHtml(table.buckets, m);
    countEl.textContent = String(table.count);
    sizeEl.textContent = String(table.size);
    factorEl.className = `val${table.load > 1 ? " bad" : ""}`;
    factorEl.textContent = `${table.count} / ${table.size} = ${formatNumber(Math.round(table.load * 100) / 100)}`;
    longestEl.textContent = String(table.longest);
  }

  function say(ok: boolean, text: string, icon: IconName = ok ? "check" : "warning") {
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(icon)}${esc(text)}`;
  }

  function add(key: string) {
    if (!key) return;
    if (table.count >= MAX_KEYS) {
      say(false, T.load.full);
      return;
    }
    const res = table.put(key, maxLoad);
    paint({ lit: res.bucket, fresh: key });
    if (res.existed) {
      lightCode("grow", "same");
      say(false, T.load.already(key), "x");
      return;
    }
    if (res.resize) {
      lightCode("grow", ["put", "check", "grow"]);
      say(true, T.load.resized(res.resize.from, res.resize.to, res.resize.moved), "layers");
      flash(sizeEl);
    } else if (maxLoad === null && table.longest >= 3) {
      lightCode("grow", "put");
      say(false, T.load.piling(table.longest));
    } else {
      lightCode("grow", maxLoad === null ? "put" : ["put", "check"]);
      say(true, T.load.added(key, res.bucket));
    }
    flash(factorEl);
  }

  function addTyped() {
    if (!input.reportValidity()) return;
    add(input.value.trim());
    input.value = "";
  }

  function reset() {
    table.clear(START);
    input.value = "";
    paint();
    lightCode("grow", null);
    status.className = "status";
    status.textContent = T.load.write;
  }

  byId("load-add").addEventListener("action", addTyped);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addTyped();
  });
  byId("load-word").addEventListener("action", () => {
    const next = WORDS.find((w) => !table.buckets.some((c) => c.includes(w)));
    if (next) add(next);
  });
  byId("load-reset").addEventListener("action", reset);
  maxEl.addEventListener("valuechange", (e) => {
    maxLoad = segValue(e) === "never" ? null : 0.75;
    reset();
  });
  reset();
}

/* ---------- 03 Hash quality ---------- */
{
  const hashEl = byId("spread-hash");
  const sizeEl = byId("spread-size");
  const bars = byId("spread-bars");
  const longestEl = byId("spread-longest");
  const emptyEl = byId("spread-empty");
  const avgEl = byId("spread-avg");
  const status = byId("spread-status");
  let name: HashName = "fnv";
  let size = 8;

  function paint() {
    const s = spread(WORDS, HASHES[name], size);
    if (bars.children.length !== size) {
      bars.style.setProperty("--n", String(size));
      bars.innerHTML = s.chains
        .map((_, i) => `<div class="ht-bar"><span class="ht-bar-n"></span><span class="ht-bar-col"><span class="ht-bar-fill"></span></span><span class="ht-idx">${i}</span></div>`)
        .join("");
    }
    // Bars stay between renders, so a new hash slides each one to its new height.
    [...bars.children].forEach((bar, i) => {
      const c = s.chains[i];
      bar.setAttribute("title", c.join(", "));
      bar.querySelector(".ht-bar-n")!.textContent = c.length ? String(c.length) : "";
      const fill = bar.querySelector<HTMLElement>(".ht-bar-fill")!;
      fill.style.transform = `scaleY(${c.length / WORDS.length})`;
      fill.classList.toggle("bad", name !== "fnv" && c.length === s.longest);
    });
    longestEl.textContent = String(s.longest);
    emptyEl.textContent = `${s.empty} / ${size}`;
    avgEl.textContent = formatNumber(Math.round(s.avg * 10) / 10);
    for (const el of [longestEl, emptyEl, avgEl]) flash(el);
    const ok = name === "fnv";
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(ok ? "check" : "warning")}${T.spread[name]}`;
    lightCode("spread", name);
  }

  hashEl.addEventListener("valuechange", (e) => {
    name = (segValue(e) ?? name) as HashName;
    paint();
  });
  sizeEl.addEventListener("valuechange", (e) => {
    size = Number(segValue(e) ?? size);
    paint();
  });
  paint();
}
