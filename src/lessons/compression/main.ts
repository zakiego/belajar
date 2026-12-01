import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/textarea";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { bytes, gunzip, gzip, hasGzip, hex, utf8 } from "./gzip";
import { REF_BYTES, lz77 } from "./lz77";
import { EXAMPLE, shopPage } from "./sample";
import { copy } from "./copy";

const T = pick(copy);

const OPS = {
  gzip: (op = "gzip", dur = 1200): PipeNode => ({ op, icon: "archive", dur, color: "var(--amber)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const pct = (part: number, whole: number) => Math.round((part / whole) * 100);

/* ---------- 01 Squeeze your own text ---------- */
{
  const root = byId("squeeze");
  const input = byId("lz-input") as HTMLTextAreaElement;
  const out = byId("lz-out");
  const hint = byId("lz-hint");
  const status = byId("lz-status");
  const example = byId("lz-example");
  const bar = (k: string) => root.querySelector<HTMLElement>(`[data-bar="${k}"]`)!;
  const val = (k: string) => root.querySelector<HTMLElement>(`[data-val="${k}"]`)!;
  let seq = 0;

  const setBar = (k: string, v: number | null, raw: number) => {
    const b = bar(k);
    b.style.transform = `scaleX(${v === null || !raw ? 0 : Math.min(1, v / raw)})`;
    b.classList.toggle("grew", v !== null && k !== "raw" && v > raw);
    val(k).textContent = v === null ? "-" : bytes(v);
  };
  const cell = (i: number, ch: string) => `<span class="c" data-i="${i}">${esc(ch)}</span>`;

  async function paint() {
    const id = ++seq;
    const text = input.value;
    if (!text) {
      out.innerHTML = `<span class="empty">${T.squeeze.empty}</span>`;
      hint.textContent = "";
      ["raw", "lz", "gz"].forEach((k) => setBar(k, null, 0));
      status.className = "status";
      status.textContent = T.squeeze.typeSome;
      lightCode("lz77", null);
      lightCode("gzip", null);
      return;
    }

    const chars = Array.from(text);
    const tokens = lz77(chars);
    const raw = utf8(text).length;
    let lzSize = 0;
    let refs = 0;
    let html = "";
    for (const t of tokens) {
      if (!t.dist) {
        lzSize += utf8(chars[t.at]).length;
        html += cell(t.at, chars[t.at]);
        continue;
      }
      refs++;
      lzSize += REF_BYTES;
      let inner = "";
      for (let k = t.at; k < t.at + t.len; k++) inner += cell(k, chars[k]);
      html += `<span class="ref" data-from="${t.at - t.dist}" data-len="${t.len}">${inner}<span class="tag">${t.dist},${t.len}</span></span>`;
    }
    out.innerHTML = html;
    const literals = tokens.length - refs;
    hint.textContent = T.squeeze.hint(literals, refs);
    setBar("raw", raw, raw);
    setBar("lz", lzSize, raw);
    lightCode("lz77", refs ? ["scan", "literal", "match"] : ["scan", "literal"]);

    if (!hasGzip) {
      setBar("gz", null, raw);
      status.className = "status";
      status.textContent = T.squeeze.noGzip;
      return;
    }
    const gz = (await gzip(text)).length;
    if (id !== seq) return;
    setBar("gz", gz, raw);
    lightCode("gzip", "gzip");
    if (gz >= raw) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${T.squeeze.tooShort}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.squeeze.saves(100 - pct(gz, raw))}`;
    }
  }

  // Point at a back-reference to light the earlier text it copies.
  const clearSrc = () => out.querySelectorAll(".src, .hover").forEach((el) => el.classList.remove("src", "hover"));
  out.addEventListener("pointerover", (e) => {
    const ref = (e.target as Element).closest<HTMLElement>(".ref");
    clearSrc();
    if (!ref) return;
    ref.classList.add("hover");
    const from = Number(ref.dataset.from);
    const len = Number(ref.dataset.len);
    for (let k = from; k < from + len; k++) out.querySelector(`.c[data-i="${k}"]`)?.classList.add("src");
  });
  out.addEventListener("pointerleave", clearSrc);

  input.addEventListener("input", () => paint());
  example.addEventListener("action", () => {
    input.value = EXAMPLE;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  paint();
}

/* ---------- 02 Finding one match ---------- */
{
  const root = byId("flow-match");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const TEXT = Array.from("to be or not to be");
  const AT = 13;
  const DIST = 13;
  const LEN = 5;
  const light = (tag: string | string[] | null) => {
    lightCode("match", tag);
    lightCode("decode", tag);
  };

  type Marks = { cur?: number; win?: number; ahead?: number; cand?: number[]; hit?: number[]; miss?: number[] };
  const cells = (chars: string[], m: Marks = {}) =>
    `<div class="cells">${chars
      .map((ch, i) => {
        const cls = [
          "cell",
          ch === " " ? "space" : "",
          m.win !== undefined && i < m.win ? "win" : "",
          m.ahead !== undefined && i > m.ahead ? "ahead" : "",
          m.cur === i ? "cur" : "",
          m.cand?.includes(i) ? "cand" : "",
          m.hit?.includes(i) ? "hit" : "",
          m.miss?.includes(i) ? "miss" : "",
        ].filter(Boolean);
        return `<span class="${cls.join(" ")}">${ch === " " ? "·" : esc(ch)}<small>${i}</small></span>`;
      })
      .join("")}</div>`;
  const legend = `<div class="cells-legend" aria-hidden="true"><span><i class="w"></i>${T.match.legendWindow}</span><span><i class="c"></i>${T.match.legendCurrent}</span><span><i class="h"></i>${T.match.legendMatch}</span></div>`;
  const literalsText = (n: number) => esc(TEXT.slice(0, n).join(""));
  const range = (a: number, n: number) => Array.from({ length: n }, (_, k) => a + k);

  const steps: Step[] = [
    {
      caption: T.match.readsLine,
      button: T.match.startReading,
      enter() {
        light(null);
        panel.innerHTML = `${label(T.match.text, ` <b>${T.match.bytes(TEXT.length)}</b>`)}${cells(TEXT)}`;
      },
    },
    {
      pending: T.match.reading,
      caption: T.match.noCopyYet,
      button: T.match.lookBack,
      async enter(ctx) {
        light("literal");
        const draw = (n: number) => {
          panel.innerHTML = `${label(T.match.readingLabel)}${cells(TEXT, { win: n, cur: n, ahead: n })}${legend}
            <div style="margin-top:18px">${label(T.match.writtenSoFar)}<p class="tokens">${literalsText(n) || " "}</p></div>`;
        };
        draw(0);
        for (let n = 1; n <= AT; n++) {
          await ctx.wait(160);
          draw(n);
        }
      },
    },
    {
      pending: T.match.lookingBack,
      caption: T.match.lookForT,
      button: T.match.compareLetters,
      async enter(ctx) {
        light("window");
        const cand: number[] = [];
        const draw = () => {
          panel.innerHTML = `${label(T.match.window, ` <b>${T.match.positions(AT - 1)}</b>`)}${cells(TEXT, { win: AT, cur: AT, ahead: AT, cand })}${legend}`;
        };
        draw();
        for (let j = AT - 1; j >= 0; j--) {
          if (TEXT[j] !== TEXT[AT]) continue;
          await ctx.wait(500);
          cand.push(j);
          draw();
        }
        panel.insertAdjacentHTML("beforeend", `<p class="mono reveal" style="margin:16px 0 0">${T.match.twoSpots(AT - cand[0], AT - cand[1])}</p>`);
      },
    },
    {
      pending: T.match.comparing,
      caption: T.match.fromBack,
      button: T.match.writePair,
      async enter(ctx) {
        light(["compare", "best"]);
        const hit: number[] = [];
        const miss: number[] = [];
        const draw = () => {
          panel.innerHTML = `${label(T.match.comparingLabel)}${cells(TEXT, { win: AT, ahead: TEXT.length, hit, miss })}${legend}`;
        };
        draw();
        // 2 back: "t" matches, then " " vs "o" doesn't
        await ctx.wait(400);
        hit.push(11, 13);
        draw();
        await ctx.wait(450);
        miss.push(12, 14);
        draw();
        await ctx.wait(700);
        hit.length = 0;
        miss.length = 0;
        draw();
        // 13 back: five in a row
        for (let k = 0; k < LEN; k++) {
          await ctx.wait(380);
          hit.push(k, AT + k);
          draw();
        }
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal" style="margin-top:18px">
            <div><span class="lab">${T.match.twoBack}</span><span class="val" style="color:var(--muted)">${T.match.tooShort}</span></div>
            <div><span class="lab">${T.match.thirteenBack}</span><span class="val" style="color:var(--lz-ref)">${T.match.longest}</span></div>
          </div>`,
        );
      },
    },
    {
      pending: T.match.writing,
      caption: T.match.onePair,
      button: T.match.decodeIt,
      async enter(ctx) {
        light("emit");
        const lit = AT;
        panel.innerHTML = `${label(T.match.gzipWrites)}<p class="tokens">${literalsText(AT)}<span class="ref reveal">(${DIST},${LEN})</span></p>`;
        await ctx.wait(600);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">${T.match.in}</span><span class="val">${TEXT.length} B</span></div>
            <div><span class="lab">${T.match.out}</span><span class="val">${T.match.outSize(lit, lit + REF_BYTES)}</span></div>
          </div>
          <p class="mono reveal" style="margin:14px 0 0;color:var(--muted)">${T.match.thousands}</p>`,
        );
      },
    },
    {
      pending: T.match.decoding,
      caption: T.match.decoderCopies,
      button: T.match.startOver,
      async enter(ctx) {
        light("unliteral");
        const outChars: string[] = TEXT.slice(0, AT);
        const draw = (hit: number[] = []) => {
          panel.innerHTML = `${label(T.match.decoderOutput)}${cells(outChars, { hit })}
            <p class="tokens" style="margin-top:22px">${literalsText(AT)}<span class="ref">(${DIST},${LEN})</span></p>`;
        };
        draw();
        await ctx.wait(700);
        light("copy");
        for (let k = 0; k < LEN; k++) {
          outChars.push(outChars[outChars.length - DIST]);
          draw([k, AT + k]);
          await ctx.wait(420);
        }
        draw(range(AT, LEN));
        const same = outChars.join("") === TEXT.join("");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${same ? "ok" : "bad"} reveal">${svg(same ? "check" : "x")}${T.match.sameBack(TEXT.length)}</div>`);
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}

/* ---------- 03 Some data won't shrink ---------- */
{
  type Kind = "html" | "random" | "twice";
  const root = byId("entropy");
  const picker = byId("ent-input");
  const peek = byId("ent-peek");
  const inEl = byId("ent-in");
  const outEl = byId("ent-out");
  const checks = byId("ent-checks");
  const status = byId("ent-status");
  const bar = (k: string) => root.querySelector<HTMLElement>(`[data-ent-bar="${k}"]`)!;
  const page = shopPage();
  const html = utf8(page);
  const inputs: Record<Kind, Promise<Uint8Array<ArrayBuffer>>> = {
    html: Promise.resolve(html),
    random: Promise.resolve(crypto.getRandomValues(new Uint8Array(html.length))),
    twice: hasGzip ? gzip(html) : Promise.resolve(html),
  };
  const outputs = new Map<Kind, Promise<number>>();
  const stats = new Map<Kind, { refs: number; covered: number }>();
  let kind: Kind = "html";
  let seq = 0;

  const row = (pass: boolean, text: string) => `<div class="check-row ${pass ? "ok" : "bad"}">${svg(pass ? "check" : "x")}${text}</div>`;

  async function paint() {
    const id = ++seq;
    const k = kind;
    const data = await inputs[k];
    if (id !== seq) return;
    peek.textContent = k === "html" ? page.slice(0, 160) : hex(data, 64);
    inEl.textContent = bytes(data.length);
    bar("in").style.transform = "scaleX(1)";
    lightCode("entropy", k);

    if (!stats.has(k)) {
      const tokens = lz77(data, 32);
      const refTokens = tokens.filter((t) => t.dist);
      stats.set(k, { refs: refTokens.length, covered: refTokens.reduce((s, t) => s + t.len, 0) });
    }
    const s = stats.get(k)!;
    const share = pct(s.covered, data.length);
    checks.innerHTML = row(share >= 20, T.entropy.repeatsCover(formatNumber(s.refs), share));

    if (!hasGzip) {
      outEl.textContent = "-";
      status.className = "status";
      status.textContent = T.entropy.noGzip;
      return;
    }
    if (!outputs.has(k)) outputs.set(k, gzip(data).then((g) => g.length));
    const size = await outputs.get(k)!;
    if (id !== seq) return;
    const grew = size >= data.length;
    outEl.textContent = bytes(size);
    const b = bar("out");
    b.style.transform = `scaleX(${Math.min(1, size / data.length)})`;
    b.classList.toggle("grew", grew);
    checks.insertAdjacentHTML("beforeend", row(!grew, grew ? T.entropy.nothingToPoint : T.entropy.eachRepeat));
    status.className = `status ${grew ? "bad" : "ok"}`;
    status.innerHTML = grew
      ? `${svg("x")}${T.entropy.grewBy(bytes(size - data.length))}`
      : `${svg("check")}${T.entropy.shrankTo(pct(size, data.length))}`;
    flash(outEl);
  }

  picker.addEventListener("valuechange", (e) => {
    kind = ((e as CustomEvent<{ value: string | null }>).detail.value ?? kind) as Kind;
    paint();
  });
  paint();
}

/* ---------- 04 Accept-Encoding and Content-Encoding ---------- */
{
  type Accept = "gzip" | "identity";
  const ACCEPT: Record<Accept, string> = { gzip: "gzip, deflate, br", identity: "identity" };
  const root = byId("flow-headers");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const page = shopPage();
  const raw = utf8(page);
  const state = { accept: "gzip" as Accept, body: null as Uint8Array<ArrayBuffer> | null };
  const zipped = () => state.accept === "gzip";
  const light = (tag: string | string[] | null) => {
    lightCode("client", tag);
    lightCode("server", tag);
  };
  const headers = (lines: [string, string, boolean?][]) =>
    `<pre class="headers">${lines
      .map(([k, v, hl]) => {
        const body = v ? `<span class="k">${esc(k)}:</span> ${esc(v)}` : esc(k);
        return hl ? `<span class="hl">${body}</span>` : body;
      })
      .join("\n")}</pre>`;
  const request = () =>
    headers([
      ["GET / HTTP/1.1", ""],
      ["Host", "shop.test"],
      ["Accept-Encoding", ACCEPT[state.accept], true],
    ]);

  const steps: Step[] = [
    {
      caption: T.headers.pickAccept,
      button: T.headers.sendRequest,
      enter() {
        light(null);
        flow.active("browser");
        state.body = null;
        panel.innerHTML = `${label(T.headers.canUnpack)}
          <ui-segmented-control id="enc-input" default-value="${state.accept}">
            <ui-segmented-control-indicator></ui-segmented-control-indicator>
            <ui-segmented-control-item value="gzip">gzip, deflate, br</ui-segmented-control-item>
            <ui-segmented-control-item value="identity">${T.headers.nothing}</ui-segmented-control-item>
          </ui-segmented-control>
          <div class="enc-pick" data-req>${request()}</div>`;
        panel.querySelector("#enc-input")!.addEventListener("valuechange", (e) => {
          state.accept = ((e as CustomEvent<{ value: string | null }>).detail.value ?? state.accept) as Accept;
          panel.querySelector("[data-req]")!.innerHTML = request();
        });
      },
    },
    {
      pending: T.headers.sending,
      caption: T.headers.acceptLists,
      button: T.headers.serverAnswers,
      async enter(ctx) {
        light("request");
        flow.active("browser");
        panel.innerHTML = `${label(T.headers.request)}${request()}`;
        await flow.move(ctx, "browser", "server", "GET /");
        flow.active("server");
      },
    },
    {
      pending: () => (zipped() ? T.headers.compressing : T.headers.readingHeaders),
      caption: () => (zipped() ? T.headers.takesGzip : T.headers.goesAsIs),
      button: T.headers.sendResponse,
      async enter(ctx) {
        flow.active("server");
        if (!zipped()) {
          light(["accept", "plain"]);
          state.body = raw;
          panel.innerHTML = `${label(T.headers.server)}<p class="mono" style="margin:0">${T.headers.identityNoGzip}</p>
            <div class="check-row bad reveal">${svg("x")}${T.headers.sendsAll(bytes(raw.length))}</div>`;
          return;
        }
        light(["accept", "gzip"]);
        const body = hasGzip ? await ctx.run(gzip(raw)) : raw;
        state.body = body;
        const p = pipe([{ k: "index.html", v: bytes(raw.length) }, OPS.gzip(), { k: "body", v: bytes(body.length), cls: "gz" }]);
        panel.innerHTML = `${label(T.headers.server)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${T.headers.smaller(100 - pct(body.length, raw.length))}</div>`);
      },
    },
    {
      pending: T.headers.sending,
      caption: () => (zipped() ? T.headers.contentEncodingTells : T.headers.noContentEncoding),
      button: T.headers.openPage,
      async enter(ctx) {
        light(zipped() ? "gzip" : "plain");
        flow.active("server");
        const body = state.body!;
        const lines: [string, string, boolean?][] = [
          ["HTTP/1.1 200 OK", ""],
          ["Content-Type", "text/html"],
        ];
        if (zipped()) lines.push(["Content-Encoding", "gzip", true]);
        lines.push(["Content-Length", String(body.length)]);
        if (zipped()) lines.push(["Vary", "Accept-Encoding"]);
        panel.innerHTML = `${label(T.headers.response)}${headers(lines)}`;
        await flow.move(ctx, "server", "browser", `200 · ${bytes(body.length)}`, zipped() ? "token" : "");
        flow.active("browser");
      },
    },
    {
      pending: () => (zipped() ? T.headers.unpacking : T.headers.opening),
      caption: () => (zipped() ? T.headers.unzips : T.headers.nothingToUnpack),
      button: T.headers.startOver,
      async enter(ctx) {
        light("unpack");
        flow.active("browser");
        const body = state.body!;
        if (!zipped()) {
          const would = hasGzip ? (await ctx.run(gzip(raw))).length : null;
          panel.innerHTML = `${label(T.headers.browser)}<div class="compare" style="margin-top:0">
              <div><span class="lab">${T.headers.sent}</span><span class="val">${bytes(body.length)}</span></div>
              ${would === null ? "" : `<div><span class="lab">${T.headers.withGzip}</span><span class="val" style="color:var(--lz-ref)">${bytes(would)}</span></div>`}
            </div>`;
          return;
        }
        const p = pipe([{ k: "body", v: bytes(body.length), cls: "gz" }, OPS.gzip("gunzip"), { k: "index.html", v: bytes(raw.length) }]);
        panel.innerHTML = `${label(T.headers.browser)}${p.html}`;
        const text = hasGzip ? new TextDecoder().decode(await ctx.run(gunzip(body))) : page;
        await ctx.wait(p.end);
        const same = text === page;
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="check-row ${same ? "ok" : "bad"} reveal">${svg(same ? "check" : "x")}${T.headers.samePage(bytes(raw.length - body.length))}</div>`,
        );
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}
