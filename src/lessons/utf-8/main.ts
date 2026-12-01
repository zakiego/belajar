import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { CLASSES, CUT_TEXT, classOf, clusterEnds, clusters, cutBytes, fill, hex, lengths, roleOf, uplus, utf8 } from "./utf8";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

// One byte as a chip, colored by what its top bits say it is.
const byteChip = (b: number, extra = "", d = 0) =>
  `<span class="u8-byte ${roleOf(b)} ${extra}"${d ? ` style="--d:${d}ms"` : ""}>${hex(b)}</span>`;

/* ---------- 01 From a character to bytes ---------- */
{
  const root = byId("encode-flow");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const CHARS = ["A", "é", "€", "👋"];
  let ch = "€";
  const cp = () => ch.codePointAt(0)!;
  const size = () => classOf(cp()) + 1;
  const light = (enc: string | null, dec: string | string[] | null = null) => {
    lightCode("encode", enc);
    lightCode("decode", dec);
  };
  const glyph = () => `<span class="u8-glyph">${esc(ch)}</span>`;

  const steps: Step[] = [
    {
      caption: T.encode.pickCaption,
      button: T.encode.codePoint,
      enter() {
        light(null);
        panel.innerHTML = `${label(T.encode.pickChar)}
          <ui-segmented-control id="u8-char" default-value="${esc(ch)}" class="u8-char-pick">
            <ui-segmented-control-indicator></ui-segmented-control-indicator>
            ${CHARS.map((c) => `<ui-segmented-control-item value="${esc(c)}">${esc(c)}</ui-segmented-control-item>`).join("")}
          </ui-segmented-control>`;
        panel.querySelector("#u8-char")!.addEventListener("valuechange", (e) => {
          ch = (e as CustomEvent<{ value: string | null }>).detail.value ?? ch;
        });
      },
    },
    {
      pending: T.encode.looking,
      caption: () => T.encode.isNumber(ch, uplus(cp()), cp()),
      button: T.encode.toBinary,
      async enter(ctx) {
        light(null);
        panel.innerHTML = `<div class="u8-hero">${glyph()}</div>`;
        await ctx.wait(500);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">${T.encode.number}</span><span class="val">${uplus(cp())}</span></div>
            <div><span class="lab">${T.encode.decimal}</span><span class="val">${cp()}</span></div>
          </div>`,
        );
      },
    },
    {
      pending: T.encode.converting,
      caption: () => T.encode.binaryCap(cp().toString(2).length),
      button: T.encode.pickSize,
      async enter(ctx) {
        light(null);
        const bin = cp().toString(2);
        panel.innerHTML = `<div class="u8-hero">${glyph()}<span class="u8-hero-cp">${uplus(cp())}</span></div>${label(T.encode.binary, ` <b>${T.encode.needs(bin.length)}</b>`)}<p class="u8-bin"></p>`;
        const out = panel.querySelector<HTMLElement>(".u8-bin")!;
        for (let k = 1; k <= bin.length; k++) {
          await ctx.wait(Math.max(60, 600 / bin.length));
          out.textContent = bin.slice(0, k);
        }
      },
    },
    {
      pending: T.encode.sizing,
      caption: () => T.encode.sizeCap(size()),
      button: T.encode.fillIt,
      async enter(ctx) {
        light(null);
        const row = classOf(cp());
        panel.innerHTML = `${label(T.encode.table)}<div class="u8-table">${CLASSES.map(
          (c, i) =>
            `<div class="u8-trow" data-row="${i}"><span>${T.encode.bytesOf(c.bytes)}</span><span>${T.encode.upTo} ${uplus(c.max)}</span><span>${c.bits} ${T.encode.bitsCol}</span><span class="u8-tpl">${c.template.join(" ")}</span></div>`,
        ).join("")}</div>`;
        for (let i = 0; i <= row; i++) {
          await ctx.wait(450);
          panel.querySelectorAll(".u8-trow").forEach((r) => r.classList.toggle("scan", Number((r as HTMLElement).dataset.row) === i));
        }
        panel.querySelector(`.u8-trow[data-row="${row}"]`)!.classList.add("hit");
        light(`b${size()}`);
      },
    },
    {
      pending: T.encode.filling,
      caption: () => T.encode.filled(fill(cp()).map((b) => hex(b.byte)).join(" ")),
      button: T.encode.readBack,
      async enter(ctx) {
        light(`b${size()}`);
        const parts = fill(cp());
        const draw = (filled: number) =>
          parts
            .map((p, i) => {
              const bits = i < filled ? `<span class="pay">${p.bits}</span>` : `<span class="x">${"x".repeat(p.bits.length)}</span>`;
              const out = i < filled ? `<span class="u8-arrow">→</span>${byteChip(p.byte, "reveal")}` : "";
              return `<div class="u8-fill"><span class="u8-bits"><span class="mk">${p.marker}</span>${bits}</span>${out}</div>`;
            })
            .join("");
        panel.innerHTML = `${label(T.encode.template)}<div class="u8-fills"></div>`;
        const box = panel.querySelector<HTMLElement>(".u8-fills")!;
        box.innerHTML = draw(0);
        for (let i = 1; i <= parts.length; i++) {
          await ctx.wait(700);
          box.innerHTML = draw(i);
        }
      },
    },
    {
      pending: T.encode.reading,
      caption: T.encode.readCap,
      button: T.encode.startOver,
      async enter(ctx) {
        light(null, "read");
        const bytes = [...utf8("a€👋")];
        panel.innerHTML = `${label(T.encode.stream)}<div class="u8-stream read"></div><div class="u8-read"></div>`;
        const stream = panel.querySelector<HTMLElement>(".u8-stream")!;
        const read = panel.querySelector<HTMLElement>(".u8-read")!;
        stream.innerHTML = bytes.map((b) => byteChip(b)).join("");
        const chips = [...stream.children] as HTMLElement[];
        let i = 0;
        for (const c of clusters("a€👋")) {
          const n = c.points[0].bytes.length;
          await ctx.wait(700);
          chips.forEach((el, k) => el.classList.toggle("on", k >= i && k < i + n));
          const lead = bytes[i];
          const top = lead.toString(2).padStart(8, "0").slice(0, n === 1 ? 1 : n + 1);
          read.insertAdjacentHTML(
            "beforeend",
            `<div class="u8-rrow reveal"><span class="u8-bits"><span class="mk">${top}</span></span><span>→ ${T.encode.bytesOf(n)}</span><span class="u8-rch">${esc(c.text)}</span></div>`,
          );
          i += n;
        }
        await ctx.wait(600);
        chips.forEach((el) => el.classList.remove("on"));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Count your own text ---------- */
{
  const input = byId("u8-input") as HTMLInputElement;
  const box = byId("u8-clusters");
  const status = byId("u8-status");
  const nums = { graphemes: byId("u8-graphemes"), points: byId("u8-points"), units: byId("u8-units"), bytes: byId("u8-bytes") };

  function paint() {
    const text = input.value;
    const n = lengths(text);
    for (const k of Object.keys(nums) as (keyof typeof nums)[]) {
      if (nums[k].textContent !== String(n[k])) flash(nums[k]);
      nums[k].textContent = String(n[k]);
    }
    if (!text) {
      box.innerHTML = `<span class="u8-empty">${T.count.empty}</span>`;
      status.className = "status";
      status.textContent = T.count.typeSome;
      lightCode("lengths", null);
      return;
    }
    box.innerHTML = clusters(text)
      .slice(0, 40)
      .map(
        (c) =>
          `<div class="u8-cluster"><span class="u8-cglyph">${c.text === " " ? "␠" : esc(c.text)}</span><span class="u8-cps">${c.points
            .map((p) => `<span class="${p.cp === 0x200d ? "zwj" : ""}">${uplus(p.cp)}</span>`)
            .join("")}</span><span class="u8-cbytes">${c.points.flatMap((p) => p.bytes).map((b) => byteChip(b)).join("")}</span></div>`,
      )
      .join("");
    if (n.units !== n.graphemes) {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${esc(T.count.lies(n.units, n.graphemes))}`;
      lightCode("lengths", ["units", "graphemes"]);
    } else if (n.bytes !== n.graphemes) {
      status.className = "status u8-warn";
      status.innerHTML = `${svg("hash")}${esc(T.count.moreBytes(n.bytes, n.graphemes))}`;
      lightCode("lengths", ["units", "bytes"]);
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${esc(T.count.agree)}`;
      lightCode("lengths", ["units", "points", "graphemes", "bytes"]);
    }
  }

  input.addEventListener("input", paint);
  document.querySelectorAll<HTMLElement>("#count [data-sample]").forEach((b) =>
    b.addEventListener("action", () => {
      input.value = b.dataset.text!;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  );
  paint();
}

/* ---------- 03 Cut at a byte limit ---------- */
{
  const slider = byId("cut-slider");
  const now = byId("cut-now");
  const stream = byId("cut-stream");
  const naive = byId("cut-naive");
  const safe = byId("cut-safe");
  const status = byId("cut-status");
  const all = utf8(CUT_TEXT);
  const ends = clusterEnds(CUT_TEXT);
  const unit = now.querySelector("small")!.outerHTML;

  // The bytes once, with a gap after each character, so the cut line has somewhere to sit.
  const starts = new Set([0, ...ends]);
  stream.innerHTML = [...all].map((b, i) => `${starts.has(i) && i ? '<span class="u8-gap"></span>' : ""}${byteChip(b)}`).join("");
  const chips = [...stream.querySelectorAll<HTMLElement>(".u8-byte")];

  const show = (el: HTMLElement, text: string) => {
    el.innerHTML = text ? esc(text).replace(/�/g, '<span class="u8-bad">�</span>') : "<span class=\"u8-muted\">\"\"</span>";
  };

  function paint(n: number) {
    const r = cutBytes(CUT_TEXT, n);
    now.innerHTML = `${n} ${unit}`;
    chips.forEach((el, i) => {
      el.classList.toggle("dropped", i >= n);
      el.classList.toggle("cutline", i === n - 1 && n < all.length);
    });
    show(naive, r.decoded);
    show(safe, r.safeText);
    flash(naive);

    if (n >= all.length) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${esc(T.cut.all)}`;
      lightCode("truncate", null);
    } else if (r.broken) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${esc(T.cut.broken)}`;
      lightCode("truncate", ["cut", "safe"]);
    } else if (!ends.includes(n) && n > 0) {
      status.className = "status u8-warn";
      status.innerHTML = `${svg("warning")}${esc(T.cut.graphemeSplit)}`;
      lightCode("truncate", "cut");
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${esc(T.cut.clean)}`;
      lightCode("truncate", "cut");
    }
  }

  slider.addEventListener("valuechange", (e) => paint(Number((e as CustomEvent<{ value: number }>).detail.value)));
  paint(all.length);
}
