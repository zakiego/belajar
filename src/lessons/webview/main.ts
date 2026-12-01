import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow, type PacketKind } from "../../kit/flow";
import { pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { phone, phoneOff, toast } from "./phone";
import { copy } from "./copy";

const T = pick(copy);
const S = T.shop;

const byId = (id: string) => document.getElementById(id)!;
const NO_FILL = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"`;

// Every step panel here is a phone on the left and notes on the right.
const split = (panel: HTMLElement, phoneHtml: string, side: string) => {
  panel.innerHTML = `<div class="wv-split">${phoneHtml}<div class="wv-side">${side}</div></div>`;
};
const sideOf = (panel: HTMLElement) => panel.querySelector<HTMLElement>(".wv-side")!;
const checkRow = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${text}</div>`;

type Kind = "native" | "web";
const rows = (items: [Kind, string, string][], start = 0) =>
  `<div class="wv-rows">${items
    .map(([kind, name, text], k) => `<div class="reveal" style="--d:${start + k * 300}ms"><i class="sw-${kind}"></i><span><b>${name}</b> ${text}</span></div>`)
    .join("")}</div>`;

const CART = [
  [S.beans, "$14"],
  [S.filters, "$4"],
];
const cartRows = (stagger: boolean) =>
  CART.map(([name, price], k) => `<div class="pg-row${stagger ? " reveal" : ""}" style="--d:${(k + 1) * 250}ms"><span>${name}</span><span>${price}</span></div>`).join("");

/* ---------- 01 Load a page ---------- */
{
  const root = byId("flow-load");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (tag: string | null) => {
    lightCode("activity", tag);
    lightCode("cart", tag);
  };
  const REQUEST = `GET /cart HTTP/1.1\nHost: shop.test\nUser-Agent: Mozilla/5.0 (Linux; Android 15; wv)`;
  const requestHtml = esc(REQUEST).replace("; wv)", `; <span class="hl">wv</span>)`);

  const steps: Step[] = [
    {
      caption: T.load.closed,
      button: T.load.launch,
      enter() {
        light(null);
        flow.active(null);
        split(panel, phoneOff(), `${label(T.load.goal)}<p class="wv-p">${T.load.goalText}</p>`);
      },
    },
    {
      caption: T.load.nativeFirst,
      button: T.load.addWebView,
      async enter(ctx) {
        light("native");
        flow.active("app");
        split(
          panel,
          phone({ title: "Shop", foot: S.checkout, reveal: { title: 0, foot: 250 } }),
          `${label(T.load.nativeViews)}${rows(
            [
              ["native", T.load.titleBar, T.load.titleBarText],
              ["native", T.load.checkout, T.load.checkoutText],
            ],
            300,
          )}`,
        );
        await ctx.wait(900);
      },
    },
    {
      caption: T.load.addsWebView,
      button: T.load.loadPage,
      async enter(ctx) {
        light("create");
        flow.active(["app", "web"]);
        split(
          panel,
          phone({ title: "Shop", foot: S.checkout, empty: "WebView", reveal: { web: 0 } }),
          `${label(T.load.theWebView)}<div class="compare" style="margin-top:0">
            <div><span class="lab">${T.load.engine}</span><span class="val">${T.load.engineVal}</span></div>
            <div><span class="lab">${T.load.addressBar}</span><span class="val">${T.load.none}</span></div>
            <div><span class="lab">${T.load.tabs}</span><span class="val">${T.load.none}</span></div>
            <div><span class="lab">${T.load.size}</span><span class="val">${T.load.sizeVal}</span></div>
          </div>`,
        );
        await ctx.wait(600);
      },
    },
    {
      pending: T.load.loading,
      caption: T.load.fetches,
      button: T.load.drawPage,
      async enter(ctx) {
        light("load");
        flow.active("web");
        split(
          panel,
          phone({ title: "Shop", foot: S.checkout, empty: T.load.loading }),
          `${label(T.load.request)}<pre class="json">${requestHtml}</pre><p class="wv-p wv-small">${T.load.wvNote}</p>`,
        );
        await flow.move(ctx, "web", "server", "GET /cart");
        flow.active("server");
        await flow.move(ctx, "server", "web", "200 HTML", "token");
        flow.active("web");
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(true, T.load.arrive));
      },
    },
    {
      pending: T.load.drawing,
      caption: T.load.fills,
      button: T.load.startOver,
      async enter(ctx) {
        light("render");
        flow.active(["app", "web"]);
        split(
          panel,
          phone({ title: "Shop", foot: S.checkout, web: `<div class="pg"><b class="pg-h reveal">${S.cart}</b>${cartRows(true)}</div>` }),
          `${label(T.load.whoDrew)}${rows(
            [
              ["native", T.load.nativeWho, T.load.nativeWhoText],
              ["web", T.load.webWho, T.load.webWhoText],
            ],
            800,
          )}`,
        );
        await ctx.wait(1500);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 The bridge ---------- */
{
  const root = byId("flow-bridge");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const BATTERY = 87;
  const state = { message: "" };
  const light = (tag: string | string[] | null) => {
    lightCode("page", tag);
    lightCode("bridge", tag);
  };
  const toastMsg = () => ({ type: "toast", text: state.message });
  const input = () => panel.querySelector("input");
  // The page after the visitor sent their message: the field turns into plain text
  const sentPage = (battery: string | null) =>
    `<div class="pg"><b class="pg-h">${S.cart}</b><div class="pg-input filled">${esc(state.message)}</div><span class="pg-cta">${S.showToast}</span>${
      battery === null ? "" : `<div class="pg-row" data-battery><span>${S.battery}</span><span>${battery}</span></div>`
    }</div>`;

  // Page to native, or back, always through the bridge in the middle
  async function cross(ctx: Ctx, dir: "in" | "out", text: string, kind: PacketKind = "token") {
    const [a, b] = dir === "in" ? ["page", "native"] : ["native", "page"];
    flow.active(a);
    await flow.move(ctx, a, "bridge", text, kind);
    flow.active("bridge");
    await flow.move(ctx, "bridge", b, text, kind);
    flow.active(b);
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.bridge.write,
      button: T.bridge.send,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("page");
        split(
          panel,
          phone({
            title: "Shop",
            web: `<div class="pg"><b class="pg-h">${S.cart}</b>
              <ui-field class="field"><ui-field-label>${T.bridge.toastText}</ui-field-label><ui-input><input ${NO_FILL} type="text" value="${esc(state.message)}" placeholder="${T.bridge.anyMessage}" maxlength="28" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>
              <ui-button data-send><button type="button" class="btn btn-secondary">${S.showToast}</button></ui-button></div>`,
          }),
          `${label(T.bridge.problem)}<p class="wv-p">${T.bridge.problemText}</p>`,
        );
        const el = input()!;
        el.addEventListener("input", () => (state.message = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
        panel.querySelector("[data-send]")!.addEventListener("action", () => r.advance());
      },
    },
    {
      pending: T.bridge.crossing,
      caption: T.bridge.onlyStrings,
      button: T.bridge.handleIt,
      async enter(ctx) {
        light("post");
        flow.active("page");
        const json = JSON.stringify(toastMsg());
        split(
          panel,
          phone({ title: "Shop", web: sentPage(null) }),
          `${label(T.bridge.objectInPage)}<pre class="json">${jsonHtml(toastMsg())}</pre>
          <div class="reveal" style="--d:500ms;margin-top:16px">${label(T.bridge.whatCrosses)}<p class="mono wv-str">${esc(json)}</p></div>`,
        );
        await ctx.wait(1100);
        await cross(ctx, "in", short(json, 16));
      },
    },
    {
      pending: T.bridge.showing,
      caption: T.bridge.kotlinParses,
      button: T.bridge.askBattery,
      async enter(ctx) {
        light("handle");
        flow.active("native");
        split(panel, phone({ title: "Shop", web: sentPage(null) }), `${label(T.bridge.nativeParses)}<pre class="json">${jsonHtml(toastMsg())}</pre>`);
        await ctx.wait(500);
        panel.querySelector(".phone")!.insertAdjacentHTML("beforeend", toast(state.message));
        await ctx.wait(700);
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(true, T.bridge.drawnByAndroid));
      },
    },
    {
      pending: T.bridge.asking,
      caption: T.bridge.asks,
      button: T.bridge.answerIt,
      async enter(ctx) {
        light("ask");
        flow.active("page");
        const msg = { type: "battery", id: 1 };
        split(
          panel,
          phone({ title: "Shop", web: sentPage("…") }),
          `${label("askNative(\"battery\")")}<pre class="json">${jsonHtml(msg)}</pre>
          <p class="wv-p reveal" style="--d:400ms;margin-top:12px">${T.bridge.promiseWaits}</p>`,
        );
        await ctx.wait(900);
        await cross(ctx, "in", short(JSON.stringify(msg), 16));
      },
    },
    {
      pending: T.bridge.answering,
      caption: T.bridge.reads,
      button: T.bridge.startOver,
      async enter(ctx) {
        light("reply");
        flow.active("native");
        const call = `onNative(1, ${BATTERY})`;
        split(panel, phone({ title: "Shop", web: sentPage("…") }), `${label(T.bridge.nativeRuns)}<p class="mono wv-str">${call}</p>`);
        await ctx.wait(600);
        await cross(ctx, "out", call, "ok");
        const cell = panel.querySelector("[data-battery] span:last-child");
        if (cell) {
          cell.textContent = `${BATTERY}%`;
          flash(cell);
        }
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(true, T.bridge.resolves(BATTERY)));
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 03 WebView or browser ---------- */
{
  type Mode = "webview" | "tab" | "system";
  const picker = byId("open-input");
  const shot = byId("open-phone");
  const hint = byId("open-hint");
  const cells = [...byId("open-matrix").querySelectorAll<HTMLElement>("[data-col]")];
  const signIn = `<div class="pg"><b class="pg-h">${S.signIn}</b><div class="pg-input">${S.email}</div><div class="pg-input">${S.password}</div><span class="pg-cta">${S.continue}</span></div>`;
  const VIEW: Record<Mode, { phone: string; cap: string; hint: string }> = {
    webview: {
      phone: phone({ title: "Shop", web: signIn }),
      cap: T.open.webviewCap,
      hint: T.open.webviewHint,
    },
    tab: {
      phone: phone({ url: "id.test", browser: "tab", web: signIn }),
      cap: T.open.tabCap,
      hint: T.open.tabHint,
    },
    system: {
      phone: phone({ url: "id.test", browser: "system", web: signIn }),
      cap: T.open.systemCap,
      hint: T.open.systemHint,
    },
  };
  let first = true;

  function paint(mode: Mode) {
    const v = VIEW[mode];
    shot.innerHTML = `<div${first ? "" : ` class="reveal"`}>${v.phone}</div><p class="ph-cap">${v.cap}</p>`;
    hint.textContent = v.hint;
    cells.forEach((c) => c.classList.toggle("on", c.dataset.col === mode));
    lightCode("open", mode);
    first = false;
  }

  picker.addEventListener("valuechange", (e) => {
    const value = (e as CustomEvent<{ value: string | null }>).detail.value;
    if (value) paint(value as Mode);
  });
  paint("webview");
}

/* ---------- 04 Lock the bridge ---------- */
{
  const root = byId("flow-guard");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const siteLabel = flow.node("site").querySelector(".node-label")!;
  const TOKEN = "sk_9f3a1c7e";
  const ASK = `{ type: "token" }`;
  const state = { host: "" };
  const light = (tag: string | string[] | null) => {
    lightCode("ad", tag);
    lightCode("handler", tag);
  };
  const hostOf = (v: string) => {
    const s = v.trim().toLowerCase();
    try {
      return new URL(s.includes("://") ? s : `https://${s}`).hostname;
    } catch {
      return s;
    }
  };
  const trusted = (host: string) => hostOf(state.host) === host;
  const AD = S.ad;
  const shopPage = (tap: boolean) =>
    `<div class="pg"><b class="pg-h">${S.cart}</b>${cartRows(false)}${
      tap ? `<ui-button data-ad><button type="button" class="pg-ad">${AD}</button></ui-button>` : `<span class="pg-ad">${AD}</span>`
    }</div>`;
  const adPage = `<div class="pg"><b class="pg-h pg-bad">${S.won}</b><p class="pg-p">${S.claimGrinder}</p><span class="pg-cta">${S.claim}</span></div>`;
  const view = (web: string, side: string, rise = false) => split(panel, phone({ title: "Shop", web, reveal: rise ? { web: 0 } : {} }), side);
  const caller = (from: string) =>
    `<div class="compare" style="margin-top:0">
      <div><span class="lab">${T.guard.from}</span><span class="val${trusted(from) ? "" : " bad"}">${from}</span></div>
      <div><span class="lab">${T.guard.allowed}</span><span class="val">${esc(hostOf(state.host))}</span></div>
    </div>`;

  // A page asks native for the token. Native answers only if the page's host is on the list.
  async function ask(ctx: Ctx, from: string, checked: boolean) {
    flow.active("web");
    await flow.move(ctx, "web", "native", ASK, from === "shop.test" ? "token" : "bad");
    flow.active("native");
    const ok = !checked || trusted(from);
    light(checked ? ["check", ok ? "answer" : "drop"] : ["attack", "answer"]);
    await ctx.wait(500);
    if (checked) {
      const safe = from === "shop.test" ? ok : !ok;
      const text = ok ? (from === "shop.test" ? T.guard.okShop : T.guard.okOther) : from === "shop.test" ? T.guard.refusedShop : T.guard.refusedOther;
      sideOf(panel).insertAdjacentHTML("beforeend", checkRow(safe, text));
    }
    await flow.move(ctx, "native", "web", ok ? TOKEN : "not allowed", ok === (from === "shop.test") ? "ok" : "bad");
    flow.active("web");
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.guard.adCaption,
      button: T.guard.tapAd,
      enter() {
        light(null);
        siteLabel.textContent = "shop.test";
        flow.active("web");
        view(
          shopPage(true),
          `${label(T.guard.theBridge)}<div class="compare" style="margin-top:0">
            <div><span class="lab">${T.guard.asksFor}</span><span class="val">${ASK}</span></div>
            <div><span class="lab">${T.guard.gets}</span><span class="val">${T.guard.loginToken}</span></div>
          </div><p class="wv-p wv-small">${T.guard.builtFor}</p>`,
        );
        panel.querySelector("[data-ad]")!.addEventListener("action", () => r.advance());
      },
    },
    {
      pending: T.guard.following,
      caption: T.guard.sameWebView,
      button: T.guard.runScript,
      async enter(ctx) {
        light(null);
        siteLabel.textContent = "ads.test";
        flow.active("web");
        view(shopPage(false), `${label(T.guard.loading)}<p class="mono" style="margin:0">https://ads.test/</p>`);
        await flow.move(ctx, "web", "site", "GET /");
        flow.active("site");
        await flow.move(ctx, "site", "web", "HTML + JS", "bad");
        flow.active("web");
        view(adPage, `${label(T.guard.nowInside, " <b>ads.test</b>")}<p class="wv-p">${T.guard.unaware}</p>`, true);
      },
    },
    {
      pending: T.guard.calling,
      caption: T.guard.scriptAsks,
      button: T.guard.fixIt,
      async enter(ctx) {
        light("attack");
        siteLabel.textContent = "ads.test";
        view(adPage, `${label(T.guard.scriptSends)}<pre class="json">${jsonHtml({ type: "token" })}</pre>`);
        await ask(ctx, "ads.test", false);
        light("steal");
        await flow.move(ctx, "web", "site", TOKEN, "bad");
        flow.active("site");
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(false, T.guard.stolen));
      },
    },
    {
      caption: T.guard.checkCaption,
      button: T.guard.tryAgain,
      validate: () => panel.querySelector("input")!.reportValidity(),
      enter() {
        light(["list", "check"]);
        siteLabel.textContent = "ads.test";
        flow.active("native");
        view(
          adPage,
          `<ui-field class="field"><ui-field-label>${T.guard.allowedHost}</ui-field-label><ui-input><input ${NO_FILL} type="text" value="${esc(state.host)}" placeholder="${T.guard.hostPlaceholder}" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
          <p class="wv-p wv-small">${T.guard.hostNote}</p>`,
        );
        const el = panel.querySelector("input")!;
        el.addEventListener("input", () => (state.host = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: T.guard.calling,
      caption: () => (trusted("ads.test") ? T.guard.adsListed : T.guard.adsRefused),
      button: T.guard.backToShop,
      async enter(ctx) {
        light("attack");
        siteLabel.textContent = "ads.test";
        view(adPage, `${label(T.guard.checksCaller)}${caller("ads.test")}`);
        await ask(ctx, "ads.test", true);
      },
    },
    {
      pending: T.guard.calling,
      caption: () => (trusted("shop.test") ? T.guard.shopWorks : T.guard.shopRefused),
      button: T.guard.startOver,
      async enter(ctx) {
        light("check");
        siteLabel.textContent = "shop.test";
        view(shopPage(false), `${label(T.guard.checksCaller)}${caller("shop.test")}`, true);
        await ask(ctx, "shop.test", true);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
