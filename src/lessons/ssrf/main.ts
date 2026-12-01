import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { CREDS_PATH, METADATA_IP, cardTitle, preview, privateRange, respond, type Defense, type Hop } from "./ssrf";
import { copy } from "./copy";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string, extra = "") => `<div class="check-row ${ok ? "ok" : "bad"}${extra}">${svg(ok ? "check" : "x")}${text}</div>`;
const card = (host: string, title: string, text = "", bad = false) =>
  `<div class="ssrf-card-box${bad ? " bad" : ""}"><span class="ssrf-host">${esc(host)}</span><b>${esc(title)}</b>${text ? `<pre>${esc(text)}</pre>` : ""}</div>`;

/* ---------- 01 A link preview fetches the cloud's keys ---------- */
{
  const root = byId("flow-ssrf");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const newsUrl = new URL("https://news.test/rain");
  const metaUrl = new URL(`http://${METADATA_IP}${CREDS_PATH}`);
  const light = (tag: string | string[] | null) => {
    lightCode("ssrf-preview", tag);
    lightCode("ssrf-imds", tag);
  };
  const setTarget = (meta: boolean) => {
    const node = flow.node("target");
    node.querySelector(".node-tile")!.innerHTML = svg(meta ? "cloud" : "globe");
    node.querySelector(".node-label")!.textContent = meta ? T.page.metadata : T.page.news;
  };
  const chat = (who: string, url: string, bad = false) =>
    `${label(T.flow.chat)}<div class="ssrf-msg"><span class="ssrf-who">${who}</span><span class="${bad ? "ssrf-bad" : ""}">${esc(url)}</span></div>`;
  const wire = (text: string) => `<pre class="ssrf-wire">${text}</pre>`;

  const steps: Step[] = [
    {
      caption: T.flow.start,
      button: T.flow.paste,
      enter() {
        light(null);
        setTarget(false);
        flow.active("you");
        panel.innerHTML = chat("ana", newsUrl.href);
      },
    },
    {
      pending: T.flow.fetching,
      caption: T.flow.fetches,
      button: T.flow.showCard,
      async enter(ctx) {
        light(["paste", "fetch"]);
        setTarget(false);
        flow.active("you");
        panel.innerHTML = `${label(T.flow.request)}${wire(`POST /preview\n{ "url": "${newsUrl.href}" }`)}`;
        await flow.move(ctx, "you", "server", "POST /preview");
        flow.active("server");
        panel.innerHTML = `${label(T.flow.serverFetch)}${wire(`GET /rain HTTP/1.1\nHost: news.test`)}`;
        await flow.move(ctx, "server", "target", "GET /rain");
        flow.active("target");
      },
    },
    {
      pending: T.flow.building,
      caption: T.flow.cardShown,
      button: T.flow.pasteInternal,
      async enter(ctx) {
        light(["reply", "card"]);
        setTarget(false);
        flow.active("target");
        const reply = respond("203.0.113.10", newsUrl);
        panel.innerHTML = `${label(T.flow.serverFetch)}${wire(`HTTP/1.1 ${reply.status} OK\n${esc(reply.body)}`)}`;
        await flow.move(ctx, "target", "server", "200 · html", "ok");
        flow.active("server");
        await flow.move(ctx, "server", "you", T.flow.card, "ok");
        flow.active("you");
        panel.innerHTML = `${label(T.flow.card)}<div class="reveal">${card("news.test", cardTitle(reply.body))}</div>`;
      },
    },
    {
      pending: T.flow.fetching,
      caption: T.flow.attackerPastes,
      button: T.flow.readReply,
      async enter(ctx) {
        light(["paste", "fetch", "imds"]);
        setTarget(true);
        flow.active("you");
        panel.innerHTML = chat("eve", metaUrl.href, true);
        await flow.move(ctx, "you", "server", "POST /preview", "bad");
        flow.active("server");
        panel.innerHTML = `${label(T.flow.serverFetch)}${wire(`GET ${CREDS_PATH} HTTP/1.1\nHost: ${METADATA_IP}`)}`;
        await flow.move(ctx, "server", "target", `GET ${short(CREDS_PATH, 14)}`, "bad");
        flow.active("target");
        panel.insertAdjacentHTML("beforeend", row(true, T.flow.fromInternet, " reveal") + row(false, T.flow.fromServer, " reveal"));
      },
    },
    {
      pending: T.flow.reading,
      caption: T.flow.creds,
      button: T.flow.showCard,
      async enter(ctx) {
        light(["imds", "keys", "reply"]);
        setTarget(true);
        flow.active("target");
        const reply = respond(METADATA_IP, metaUrl);
        await flow.move(ctx, "target", "server", "200 · JSON", "bad");
        flow.active("server");
        panel.innerHTML = `${label(T.flow.metadataReply, ` <b>${METADATA_IP}</b>`)}<pre class="json reveal">${jsonHtml(JSON.parse(reply.body), "SecretAccessKey")}</pre>`;
      },
    },
    {
      pending: T.flow.building,
      caption: T.flow.leaked,
      button: T.flow.startOver,
      async enter(ctx) {
        light("card");
        setTarget(true);
        flow.active("server");
        const reply = respond(METADATA_IP, metaUrl);
        await flow.move(ctx, "server", "you", T.flow.card, "bad");
        flow.active("you");
        const lines = reply.body.split("\n");
        panel.innerHTML = `${label(T.flow.card)}<div class="reveal">${card(METADATA_IP, lines[0] + " …", lines.slice(1, 5).join("\n"), true)}</div>
          ${row(false, T.flow.canCall, " reveal")}<p class="note reveal">${svg("shield")}${T.flow.imds}</p>`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Sneak past the filter ---------- */
{
  const input = byId("b-input") as HTMLInputElement;
  const hopsEl = byId("b-hops");
  const cardEl = byId("b-card");
  const status = byId("b-status");
  let defense: Defense = "none";
  let last = "";

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };
  const light = (tags: string[] | null) => {
    const key = (tags ?? []).join();
    if (key === last) return;
    last = key;
    lightCode("ssrf-guard", tags);
  };

  function checkLine(h: Hop) {
    const c = h.check;
    if (c.ok) return `<div class="ssrf-line ok">${svg("check")}${T.bypass.passed}</div>`;
    const text =
      c.why === "blocklist"
        ? T.bypass.blockedBlocklist
        : c.why === "allowlist"
          ? T.bypass.blockedAllow
          : c.why === "scheme"
            ? T.bypass.blockedScheme
            : T.bypass.blockedRange(c.range!.cidr, T.bypass.ranges[c.range!.key]);
    return `<div class="ssrf-line bad">${svg("x")}${text}</div>`;
  }

  function hopHtml(h: Hop, i: number) {
    const resolved = h.url.protocol === "http:" || h.url.protocol === "https:" ? `${esc(h.url.hostname)} → ${h.ip ? esc(h.ip) : T.bypass.dnsFail}` : "";
    let reply = "";
    if (h.error === "scheme") reply = `<div class="ssrf-line">${T.bypass.scheme(esc(h.url.protocol))}</div>`;
    else if (h.response?.kind === "redirect") reply = `<div class="ssrf-line warn">${svg("arrow")}${T.bypass.redirectTo(esc(h.response.location!))}</div>`;
    else if (h.response) reply = `<div class="ssrf-line">${T.bypass.reply(h.response.status)}</div>`;
    return `<li><span class="ssrf-n">${T.bypass.hop(i + 1)}</span><div class="ssrf-hop">
        <code>${esc(h.url.href)}</code>
        ${resolved ? `<div class="ssrf-line">${resolved}</div>` : ""}
        ${defense === "none" ? "" : checkLine(h)}
        ${reply}
      </div></li>`;
  }

  function paint() {
    const raw = input.value.trim();
    if (!raw) {
      hopsEl.innerHTML = "";
      cardEl.innerHTML = `<p class="ssrf-empty">${T.bypass.emptyCard}</p>`;
      setStatus("", T.bypass.write);
      return light(defense === "none" ? null : [defense]);
    }
    const { hops, error } = preview(raw, defense);
    if (error) {
      hopsEl.innerHTML = "";
      cardEl.innerHTML = `<p class="ssrf-empty">${T.bypass.emptyCard}</p>`;
      setStatus("bad", `${svg("warning")}${T.bypass.parse}`);
      return light(defense === "none" ? null : [defense]);
    }
    hopsEl.innerHTML = hops.map(hopHtml).join("");
    const end = hops.at(-1)!;
    const blocked = !end.check.ok;
    const reply = end.response;
    const redirected = hops.length > 1;

    const tags: string[] = defense === "none" ? [] : [defense];
    if (redirected && (defense === "ranges" || defense === "allowlist")) tags.push("hop");
    if (defense === "ranges" && !blocked && reply) tags.push("fetch");
    light(tags.length ? tags : null);

    if (blocked) {
      cardEl.innerHTML = `<p class="ssrf-empty">${T.bypass.emptyCard}</p>`;
      return setStatus("ok", `${svg("shield")}${T.bypass.blocked}`);
    }
    if (!reply || reply.kind === "redirect") {
      cardEl.innerHTML = `<p class="ssrf-empty">${T.bypass.emptyCard}</p>`;
      return setStatus("", T.bypass.nothing);
    }
    const internal = end.ip !== null && privateRange(end.ip) !== null;
    const isJson = reply.body.startsWith("{");
    const title = isJson ? "{ \"Code\": \"Success\", …" : cardTitle(reply.body);
    const text = isJson ? reply.body.split("\n").slice(2, 5).join("\n") : reply.kind === "metadata" ? reply.body : "";
    cardEl.innerHTML = card(end.url.host, title, text, internal);
    setStatus(internal ? "bad" : "ok", internal ? `${svg("warning")}${T.bypass.leaked}` : `${svg("check")}${T.bypass.safe}`);
  }

  input.addEventListener("input", () => {
    paint();
    flash(hopsEl);
  });
  document.querySelectorAll<HTMLElement>("#bypass [data-url]").forEach((b) => {
    b.addEventListener("action", () => {
      input.value = b.dataset.url!;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    });
  });
  byId("b-defense").addEventListener("valuechange", (e) => {
    defense = ((e as CustomEvent<{ value: string | null }>).detail.value ?? "none") as Defense;
    paint();
    flash(hopsEl);
  });
  paint();
}
