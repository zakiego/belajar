import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { ALPHABET, TOKEN, bin, browserBase64, decode, encode, groups, hex, utf8 } from "./b64";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

// Bits as cells. `split` is where groups end (every 8 for bytes, every 6 for base64).
const bitCells = (bits: string, split: number, zerosFrom = Infinity) =>
  `<div class="b64-bits">${[...bits]
    .map((b, i) => `<span class="g${Math.floor(i / split) % 4}${i >= zerosFrom ? " zero" : ""}${i % split === 0 && i ? " gap" : ""}">${b}</span>`)
    .join("")}</div>`;
const outHtml = (s: string) => esc(s).replace(/=/g, '<span class="pad">=</span>');

/* ---------- 01 3 bytes in, 4 characters out ---------- */
{
  const root = byId("walk-flow");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const HI = [...utf8("Hi!")];
  const [g3] = groups(HI);
  const [g2] = groups(utf8("Hi"));
  const light = (tag: string | string[] | null) => lightCode("encode", tag);

  const byteRows = (text: string, bytes: number[]) =>
    `<div class="compare" style="margin-top:0">${bytes
      .map((b, i) => `<div class="reveal" style="--d:${i * 200}ms"><span class="lab">"${esc(text[i])}" ${hex(b)}</span><span class="val b64-g${i}">${bin(b, 8)}</span></div>`)
      .join("")}</div>`;
  const sextetRow = (vals: number[], chars?: string[]) =>
    `<div class="b64-sextets">${vals
      .map((v, i) => `<span class="reveal g${i}" style="--d:${i * 160}ms"><b>${v}</b>${chars ? `<i>${esc(chars[i])}</i>` : ""}</span>`)
      .join("")}</div>`;
  const alphabet = (hits: number[] = []) =>
    `<div class="b64-abc">${[...ALPHABET].map((ch, i) => `<span class="${hits.includes(i) ? "hit" : ""}"><small>${i}</small>${ch}</span>`).join("")}</div>`;

  const steps: Step[] = [
    {
      caption: T.walk.intro,
      button: T.walk.getBytes,
      enter() {
        light(null);
        panel.innerHTML = `${label(T.walk.input)}<p class="b64-hero">Hi!</p>`;
      },
    },
    {
      pending: T.walk.reading,
      caption: T.walk.asBytes,
      button: T.walk.regroup,
      async enter(ctx) {
        light("bytes");
        panel.innerHTML = `${label(T.walk.bytes)}${byteRows("Hi!", HI)}`;
        await ctx.wait(800);
      },
    },
    {
      pending: T.walk.regrouping,
      caption: T.walk.cutSix,
      button: T.walk.lookUp,
      async enter(ctx) {
        light("bytes");
        const bits = HI.map((b) => bin(b, 8)).join("");
        panel.innerHTML = `${label(T.walk.bytes)}<div class="b64-swap">${bitCells(bits, 8)}</div>`;
        await ctx.wait(900);
        light("split");
        const swap = panel.querySelector<HTMLElement>(".b64-swap")!;
        await ctx.animate(swap, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
        panel.innerHTML = `${label(T.walk.sixes)}<div class="b64-swap reveal">${bitCells(bits, 6)}</div>`;
        await ctx.wait(700);
        panel.insertAdjacentHTML("beforeend", sextetRow(g3.sextets));
      },
    },
    {
      pending: T.walk.looking,
      caption: T.walk.looked,
      button: T.walk.twoBytes,
      async enter(ctx) {
        light("lookup");
        panel.innerHTML = `${label(T.walk.table)}${sextetRow(g3.sextets)}<div class="b64-abc-wrap">${alphabet()}</div><p class="b64-out big"></p>`;
        const wrap = panel.querySelector<HTMLElement>(".b64-abc-wrap")!;
        const out = panel.querySelector<HTMLElement>(".b64-out")!;
        for (let k = 0; k < 4; k++) {
          await ctx.wait(600);
          wrap.innerHTML = alphabet(g3.sextets.slice(0, k + 1));
          out.textContent = g3.chars.slice(0, k + 1).join("");
        }
      },
    },
    {
      pending: T.walk.padding,
      caption: T.walk.padded,
      button: T.walk.sizeCost,
      async enter(ctx) {
        light("pad");
        const bits = g2.bytes.map((b) => bin(b, 8)).join("") + "00";
        panel.innerHTML = `${label(T.walk.two, "")}${bitCells(bits, 6, 16)}<p class="b64-zero-note reveal" style="--d:300ms"><span></span>${T.walk.zeros}</p>`;
        await ctx.wait(800);
        panel.insertAdjacentHTML("beforeend", sextetRow(g2.sextets, g2.chars));
        await ctx.wait(900);
        panel.insertAdjacentHTML("beforeend", `<p class="b64-out big reveal">${outHtml(encode(g2.bytes))}</p>`);
      },
    },
    {
      pending: T.walk.sizing,
      caption: T.walk.cost,
      button: T.walk.startOver,
      async enter(ctx) {
        light(null);
        panel.innerHTML = `${label(T.walk.size)}<div class="b64-size">
          <div><span class="lab">${T.walk.file(750)}</span><span class="b64-track"><i style="--w:0.75"></i></span></div>
          <div><span class="lab">${T.walk.inBase64(1000)}</span><span class="b64-track"><i class="out" style="--w:1"></i></span></div>
        </div>`;
        await ctx.wait(50);
        panel.querySelectorAll<HTMLElement>(".b64-track i").forEach((i) => i.classList.add("on"));
        await ctx.wait(900);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Encode your own text ---------- */
{
  const input = byId("b64-input") as HTMLInputElement;
  const groupsEl = byId("b64-groups");
  const out = byId("b64-out");
  const inEl = byId("b64-in");
  const charsEl = byId("b64-chars");
  const overEl = byId("b64-over");
  const checks = byId("b64-checks");
  const SHOW = 5;
  let url = false;

  function paint() {
    const bytes = utf8(input.value);
    if (!bytes.length) {
      groupsEl.innerHTML = `<span class="b64-empty">${T.encode.empty}</span>`;
      out.innerHTML = `<span class="b64-empty">-</span>`;
      inEl.textContent = charsEl.textContent = "0";
      overEl.textContent = "-";
      checks.innerHTML = "";
      lightCode("enc", null);
      lightCode("url", null);
      return;
    }
    const gs = groups(bytes, url);
    const encoded = encode(bytes, url);
    groupsEl.innerHTML =
      gs
        .slice(0, SHOW)
        .map(
          (g) =>
            `<div class="b64-grow"><span class="b64-hex">${g.bytes.map(hex).join(" ")}</span><span class="b64-six">${g.sextets.map((v) => bin(v, 6)).join(" ")}</span><span class="b64-chars">${esc(g.chars.join(""))}${url ? "" : `<span class="pad">${"=".repeat(g.pad)}</span>`}</span></div>`,
        )
        .join("") + (gs.length > SHOW ? `<p class="b64-more">${T.encode.more(gs.length - SHOW)}</p>` : "");
    out.innerHTML = outHtml(encoded);
    inEl.textContent = String(bytes.length);
    charsEl.textContent = String(encoded.length);
    overEl.textContent = `${Math.round((encoded.length / bytes.length - 1) * 100)}%`;
    flash(charsEl);

    const browser = browserBase64(bytes);
    const same = url ? browser.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === encoded : browser === encoded;
    const pad = gs.at(-1)!.pad;
    const row = (ok: boolean, text: string, icon: IconName = ok ? "check" : "x") =>
      `<div class="check-row ${ok ? "ok" : "bad"}">${svg(icon)}${esc(text)}</div>`;
    checks.innerHTML =
      row(same, same ? (url ? T.encode.urlMatches : T.encode.matches) : T.encode.differs) +
      (url ? row(true, T.encode.noPadUrl, "check") : pad ? `<div class="check-row b64-padrow">${svg("hash")}${esc(T.encode.pad(pad))}</div>` : row(true, T.encode.noPad));
    lightCode("enc", pad ? ["bytes", "split", "lookup", "pad"] : ["bytes", "split", "lookup"]);
    lightCode("url", url ? "url" : "std");
  }

  input.addEventListener("input", paint);
  byId("b64-alpha").addEventListener("valuechange", (e) => {
    url = (e as CustomEvent<{ value: string | null }>).detail.value === "url";
    paint();
  });
  paint();
}

/* ---------- 03 Put it in a URL ---------- */
{
  const root = byId("link-flow");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  let token = [...TOKEN];
  let url = false;
  const light = (tag: string | string[] | null) => lightCode("query", tag);
  const link = () => `https://shop.test/reset?token=${encode(token, url)}`;
  // What the server gets back out of the query string. URLSearchParams decodes + as a space.
  const received = () => new URL(link()).searchParams.get("token") ?? "";
  const tokenHtml = (s: string) => esc(s).replace(/\+/g, '<span class="b64-plus">+</span>').replace(/ /g, '<span class="b64-space">␠</span>');

  const steps: Step[] = [
    {
      caption: T.url.pick,
      button: T.url.send,
      enter() {
        light(null);
        flow.active("mail");
        panel.innerHTML = `${label(T.page.token)}<p class="b64-hexline" id="b64-token">${token.map(hex).join(" ")}</p>
          <div class="b64-tokbar">
            <ui-segmented-control id="b64-link-alpha" default-value="${url ? "url" : "std"}">
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="std">${T.page.standard}</ui-segmented-control-item>
              <ui-segmented-control-item value="url">${T.page.url}</ui-segmented-control-item>
            </ui-segmented-control>
            <ui-button id="b64-new"><button type="button" class="btn btn-secondary">${svg("dice")}${T.page.newToken}</button></ui-button>
          </div>`;
        panel.querySelector("#b64-link-alpha")!.addEventListener("valuechange", (e) => {
          url = (e as CustomEvent<{ value: string | null }>).detail.value === "url";
        });
        panel.querySelector("#b64-new")!.addEventListener("action", () => {
          token = [...crypto.getRandomValues(new Uint8Array(11))];
          const el = panel.querySelector<HTMLElement>("#b64-token")!;
          el.textContent = token.map(hex).join(" ");
          flash(el);
        });
      },
    },
    {
      pending: T.url.sending,
      caption: T.url.sent,
      button: T.url.read,
      async enter(ctx) {
        light("link");
        flow.active("mail");
        panel.innerHTML = `${label(T.page.link)}<p class="b64-link">${tokenHtml(link()).replace("?token=", '?token=<span class="b64-q">')}</span></p>`;
        await flow.move(ctx, "mail", "server", "GET /reset?token=…", "token");
        flow.active("server");
      },
    },
    {
      pending: T.url.reading,
      caption: () => {
        const sent = encode(token, url);
        if (!sent.includes("+")) return T.url.lucky;
        return received() === sent ? T.url.ok : T.url.broken;
      },
      button: T.walk.startOver,
      async enter(ctx) {
        light(["read", "decode"]);
        flow.active("server");
        const got = received();
        const bytes = decode(got, url);
        const same = bytes !== null && bytes.join() === token.join();
        panel.innerHTML = `${label(T.page.serverReads)}<p class="b64-link">${tokenHtml(got)}</p>`;
        await ctx.wait(700);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:18px">${label(T.page.decodesTo)}<p class="b64-hexline ${same ? "" : "bad"}">${bytes ? bytes.map(hex).join(" ") : T.url.invalid}</p></div>
           <div class="check-row ${same ? "ok" : "bad"} reveal" style="--d:300ms">${svg(same ? "check" : "x")}${same ? T.url.ok : T.url.broken}</div>`,
        );
      },
    },
  ];
  runner(root, steps).go(0);
}
