import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow, type PacketKind } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { phone, phoneOff, toast } from "./phone";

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
  ["Coffee beans", "$14"],
  ["Paper filters", "$4"],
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
      caption: "A shopping app sits closed on the phone",
      button: "Launch the app",
      enter() {
        light(null);
        flow.active(null);
        split(panel, phoneOff(), `${label("Goal")}<p class="wv-p">Show a web page inside a native app, without the browser around it</p>`);
      },
    },
    {
      caption: "The app draws its native parts first: a title bar and a button",
      button: "Add a WebView",
      async enter(ctx) {
        light("native");
        flow.active("app");
        split(
          panel,
          phone({ title: "Shop", foot: "Checkout", reveal: { title: 0, foot: 250 } }),
          `${label("Native views")}${rows(
            [
              ["native", "Title bar:", "an Android View or a UIKit view"],
              ["native", "Checkout:", "a native button, built into the app"],
            ],
            300,
          )}`,
        );
        await ctx.wait(900);
      },
    },
    {
      caption: "Then it adds a WebView: a browser engine with no address bar and no tabs",
      button: "Load the page",
      async enter(ctx) {
        light("create");
        flow.active(["app", "web"]);
        split(
          panel,
          phone({ title: "Shop", foot: "Checkout", empty: "WebView", reveal: { web: 0 } }),
          `${label("The WebView")}<div class="compare" style="margin-top:0">
            <div><span class="lab">engine</span><span class="val">Chromium on Android, WebKit on iOS</span></div>
            <div><span class="lab">address bar</span><span class="val">none</span></div>
            <div><span class="lab">tabs</span><span class="val">none</span></div>
            <div><span class="lab">size</span><span class="val">whatever the app gives it</span></div>
          </div>`,
        );
        await ctx.wait(600);
      },
    },
    {
      pending: "Loading…",
      caption: "loadUrl() fetches the page over the network, like any browser",
      button: "Draw the page",
      async enter(ctx) {
        light("load");
        flow.active("web");
        split(
          panel,
          phone({ title: "Shop", foot: "Checkout", empty: "Loading…" }),
          `${label("Request")}<pre class="json">${requestHtml}</pre><p class="wv-p wv-small">The <b>wv</b> tells the site it's inside a WebView</p>`,
        );
        await flow.move(ctx, "web", "server", "GET /cart");
        flow.active("server");
        await flow.move(ctx, "server", "web", "200 HTML", "token");
        flow.active("web");
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(true, "HTML, CSS and JS arrive"));
      },
    },
    {
      pending: "Drawing…",
      caption: "The page fills the middle. Everything around it stays native",
      button: "Start over",
      async enter(ctx) {
        light("render");
        flow.active(["app", "web"]);
        split(
          panel,
          phone({ title: "Shop", foot: "Checkout", web: `<div class="pg"><b class="pg-h reveal">Your cart</b>${cartRows(true)}</div>` }),
          `${label("Who drew what")}${rows(
            [
              ["native", "Title bar and Checkout:", "app code. Changing them needs an app update"],
              ["web", "The cart:", "HTML from shop.test. Change it on the server and every phone gets it"],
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
    `<div class="pg"><b class="pg-h">Your cart</b><div class="pg-input filled">${esc(state.message)}</div><span class="pg-cta">Show toast</span>${
      battery === null ? "" : `<div class="pg-row" data-battery><span>Battery</span><span>${battery}</span></div>`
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
      caption: "Write a message in the web page, then send it to the app",
      button: "Send to native",
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("page");
        split(
          panel,
          phone({
            title: "Shop",
            web: `<div class="pg"><b class="pg-h">Your cart</b>
              <ui-field class="field"><ui-field-label>Toast text</ui-field-label><ui-input><input ${NO_FILL} type="text" value="${esc(state.message)}" placeholder="Any message" maxlength="28" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>
              <ui-button data-send><button type="button" class="btn btn-secondary">Show toast</button></ui-button></div>`,
          }),
          `${label("The problem")}<p class="wv-p">A toast is native UI. The page can't draw one, so it has to ask the app</p>`,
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
      pending: "Crossing the bridge…",
      caption: "Only strings cross the bridge, so the page sends JSON",
      button: "Handle it",
      async enter(ctx) {
        light("post");
        flow.active("page");
        const json = JSON.stringify(toastMsg());
        split(
          panel,
          phone({ title: "Shop", web: sentPage(null) }),
          `${label("Object in the page")}<pre class="json">${jsonHtml(toastMsg())}</pre>
          <div class="reveal" style="--d:500ms;margin-top:16px">${label("What crosses: one string")}<p class="mono wv-str">${esc(json)}</p></div>`,
        );
        await ctx.wait(1100);
        await cross(ctx, "in", short(json, 16));
      },
    },
    {
      pending: "Showing the toast…",
      caption: "Kotlin parses the string and shows a real Android toast",
      button: "Ask for the battery",
      async enter(ctx) {
        light("handle");
        flow.active("native");
        split(panel, phone({ title: "Shop", web: sentPage(null) }), `${label("Native parses it")}<pre class="json">${jsonHtml(toastMsg())}</pre>`);
        await ctx.wait(500);
        panel.querySelector(".phone")!.insertAdjacentHTML("beforeend", toast(state.message));
        await ctx.wait(700);
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(true, "Drawn by Android, not by the page"));
      },
    },
    {
      pending: "Asking…",
      caption: "Now the page asks a question, with an id so the answer finds its way back",
      button: "Answer it",
      async enter(ctx) {
        light("ask");
        flow.active("page");
        const msg = { type: "battery", id: 1 };
        split(
          panel,
          phone({ title: "Shop", web: sentPage("…") }),
          `${label("askNative(\"battery\")")}<pre class="json">${jsonHtml(msg)}</pre>
          <p class="wv-p reveal" style="--d:400ms;margin-top:12px">Its promise waits in a map under id 1</p>`,
        );
        await ctx.wait(900);
        await cross(ctx, "in", short(JSON.stringify(msg), 16));
      },
    },
    {
      pending: "Answering…",
      caption: "Native reads the battery and calls a function inside the page",
      button: "Start over",
      async enter(ctx) {
        light("reply");
        flow.active("native");
        const call = `onNative(1, ${BATTERY})`;
        split(panel, phone({ title: "Shop", web: sentPage("…") }), `${label("Native runs this in the page")}<p class="mono wv-str">${call}</p>`);
        await ctx.wait(600);
        await cross(ctx, "out", call, "ok");
        const cell = panel.querySelector("[data-battery] span:last-child");
        if (cell) {
          cell.textContent = `${BATTERY}%`;
          flash(cell);
        }
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(true, `id 1 matches, so askNative resolves with ${BATTERY}`));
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
  const signIn = `<div class="pg"><b class="pg-h">Sign in</b><div class="pg-input">Email</div><div class="pg-input">Password</div><span class="pg-cta">Continue</span></div>`;
  const VIEW: Record<Mode, { phone: string; cap: string; hint: string }> = {
    webview: {
      phone: phone({ title: "Shop", web: signIn }),
      cap: "Inside Shop, drawn by Shop",
      hint: "Shop owns this page and can read what you type. Use it only for your own pages",
    },
    tab: {
      phone: phone({ url: "id.test", browser: "tab", web: signIn }),
      cap: "Inside Shop, drawn by the browser",
      hint: "The browser owns the page, so Shop can't look inside. Sign-in belongs here",
    },
    system: {
      phone: phone({ url: "id.test", browser: "system", web: signIn }),
      cap: "In the browser app",
      hint: "Just as private, but the visitor leaves your app",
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
  const AD = "Ad: win a free grinder";
  const shopPage = (tap: boolean) =>
    `<div class="pg"><b class="pg-h">Your cart</b>${cartRows(false)}${
      tap ? `<ui-button data-ad><button type="button" class="pg-ad">${AD}</button></ui-button>` : `<span class="pg-ad">${AD}</span>`
    }</div>`;
  const adPage = `<div class="pg"><b class="pg-h pg-bad">You won!</b><p class="pg-p">Claim your free grinder</p><span class="pg-cta">Claim</span></div>`;
  const view = (web: string, side: string, rise = false) => split(panel, phone({ title: "Shop", web, reveal: rise ? { web: 0 } : {} }), side);
  const caller = (from: string) =>
    `<div class="compare" style="margin-top:0">
      <div><span class="lab">from</span><span class="val${trusted(from) ? "" : " bad"}">${from}</span></div>
      <div><span class="lab">allowed</span><span class="val">${esc(hostOf(state.host))}</span></div>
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
      const text = ok ? (from === "shop.test" ? "On the list, so the shop gets its token" : "On the list, so the token goes out") : from === "shop.test" ? "Not on the list. Even your own page is refused" : "Not on the list. The token stays in the app";
      sideOf(panel).insertAdjacentHTML("beforeend", checkRow(safe, text));
    }
    await flow.move(ctx, "native", "web", ok ? TOKEN : "not allowed", ok === (from === "shop.test") ? "ok" : "bad");
    flow.active("web");
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "The shop page carries an ad. Tap it, and the WebView follows the link",
      button: "Tap the ad",
      enter() {
        light(null);
        siteLabel.textContent = "shop.test";
        flow.active("web");
        view(
          shopPage(true),
          `${label("The bridge")}<div class="compare" style="margin-top:0">
            <div><span class="lab">asks for</span><span class="val">${ASK}</span></div>
            <div><span class="lab">gets</span><span class="val">the user's login token</span></div>
          </div><p class="wv-p wv-small">Built for shop.test's own pages</p>`,
        );
        panel.querySelector("[data-ad]")!.addEventListener("action", () => r.advance());
      },
    },
    {
      pending: "Following the link…",
      caption: "Same WebView, same bridge. Only the page inside changed",
      button: "Run its script",
      async enter(ctx) {
        light(null);
        siteLabel.textContent = "ads.test";
        flow.active("web");
        view(shopPage(false), `${label("Loading")}<p class="mono" style="margin:0">https://ads.test/</p>`);
        await flow.move(ctx, "web", "site", "GET /");
        flow.active("site");
        await flow.move(ctx, "site", "web", "HTML + JS", "bad");
        flow.active("web");
        view(adPage, `${label("Now inside the WebView", " <b>ads.test</b>")}<p class="wv-p">The bridge doesn't know the page changed</p>`, true);
      },
    },
    {
      pending: "Calling the bridge…",
      caption: "Its script asks for the token, and native code hands it over",
      button: "Fix it",
      async enter(ctx) {
        light("attack");
        siteLabel.textContent = "ads.test";
        view(adPage, `${label("Its script sends")}<pre class="json">${jsonHtml({ type: "token" })}</pre>`);
        await ask(ctx, "ads.test", false);
        light("steal");
        await flow.move(ctx, "web", "site", TOKEN, "bad");
        flow.active("site");
        sideOf(panel).insertAdjacentHTML("beforeend", checkRow(false, "ads.test now has the user's login token"));
      },
    },
    {
      caption: "Native can check which site sent a message. Write the one host to trust",
      button: "Try the ad again",
      validate: () => panel.querySelector("input")!.reportValidity(),
      enter() {
        light(["list", "check"]);
        siteLabel.textContent = "ads.test";
        flow.active("native");
        view(
          adPage,
          `<ui-field class="field"><ui-field-label>Allowed host</ui-field-label><ui-input><input ${NO_FILL} type="text" value="${esc(state.host)}" placeholder="Your site's host" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>
          <p class="wv-p wv-small">Each message carries the host of the page that sent it, and the page can't fake it</p>`,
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
      pending: "Calling the bridge…",
      caption: () => (trusted("ads.test") ? "ads.test is on your list, so it still gets the token" : "ads.test isn't on the list, so native refuses"),
      button: "Back to the shop",
      async enter(ctx) {
        light("attack");
        siteLabel.textContent = "ads.test";
        view(adPage, `${label("Native checks the caller")}${caller("ads.test")}`);
        await ask(ctx, "ads.test", true);
      },
    },
    {
      pending: "Calling the bridge…",
      caption: () => (trusted("shop.test") ? "Back on shop.test, the same call still works" : "shop.test isn't on your list, so your own page is refused too"),
      button: "Start over",
      async enter(ctx) {
        light("check");
        siteLabel.textContent = "shop.test";
        view(shopPage(false), `${label("Native checks the caller")}${caller("shop.test")}`, true);
        await ask(ctx, "shop.test", true);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
