import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";
import { begin, bodyOf, finish, hash, newApi, repeat, send, uuid4, type Op, type Outcome, type Response } from "./idem";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}${text}</div>`;
const shortKey = (k: string) => (k.length > 13 ? `${k.slice(0, 13)}…` : k);

// A response as the client sees it: status line, headers, then the JSON body.
function responseHtml(r: Response) {
  const ok = r.status < 300;
  const head = [`<span class="${ok ? "ip-ok" : "ip-bad"}">HTTP/1.1 ${r.status} ${esc(r.text)}</span>`];
  if (r.replayed) head.push(`<span class="hl">Idempotent-Replayed: true</span>`);
  const body = r.charge ? { id: r.charge.id, amount: r.charge.amount * 100, currency: "usd" } : { error: r.status === 409 ? "request_in_progress" : "key_reused_with_different_body" };
  return `<pre class="ip-wire">${head.join("\n")}\n\n${esc(JSON.stringify(body))}</pre>`;
}

/* ---------- 01 One key, one charge ---------- */
{
  const root = byId("flow-idem");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const KEY = "5f0c2a9e-41d7-4b0e-9c3a-8e21d6f04b7a";
  const BODY_HASH = hash(bodyOf(20));
  const CHARGE = { id: `ch_${hash(KEY)}`, amount: 20 };
  const light = (tag: string | null) => {
    lightCode("client", tag);
    lightCode("server", tag);
  };

  const order = (key: string | null) => `<div class="compare" style="margin-top:0">
      <div><span class="lab">${F.order}</span><span class="val">${F.orderValue}</span></div>
      <div><span class="lab">${F.key}</span><span class="val ${key ? "" : "ip-muted"}">${key ? esc(key) : F.notMade}</span></div>
    </div>`;
  const record = (state: "processing" | "done") => `<div class="compare" style="margin-top:0">
      <div><span class="lab">${F.key}</span><span class="val">${shortKey(KEY)}</span></div>
      <div><span class="lab">${F.body}</span><span class="val">${BODY_HASH}</span></div>
      <div><span class="lab">${F.state}</span><span class="val ${state === "done" ? "ip-ok" : "ip-warn"}">${state}</span></div>
      <div><span class="lab">${F.resp}</span><span class="val">${state === "done" ? `201 · ${CHARGE.id}` : "-"}</span></div>
    </div>`;
  const ledger = (n: number) =>
    `<div class="reveal" style="margin-top:16px">${label(F.ledger)}<div class="compare" style="margin-top:0">${
      n ? `<div><span class="lab">${CHARGE.id}</span><span class="val">$20</span></div>` : ""
    }</div></div>`;

  const steps: Step[] = [
    {
      caption: F.aboutToPay,
      button: F.makeKey,
      enter() {
        light(null);
        flow.active("app");
        panel.innerHTML = order(null);
      },
    },
    {
      caption: F.oneKey,
      button: F.sendPayment,
      enter() {
        light("key");
        flow.active("app");
        panel.innerHTML = order(KEY);
        flash(panel.querySelector(".compare > div:last-child .val"));
      },
    },
    {
      pending: F.sending,
      caption: F.lookup,
      button: F.lockCharge,
      async enter(ctx) {
        light("send");
        flow.active("app");
        panel.innerHTML = order(KEY);
        await flow.move(ctx, "app", "api", "POST /payments", "token");
        flow.active("api");
        light("lookup");
        await flow.move(ctx, "api", "keys", `GET ${shortKey(KEY)}`);
        flow.active("keys");
        panel.insertAdjacentHTML("beforeend", row(true, "search", F.notFound));
      },
    },
    {
      pending: F.charging,
      caption: F.saved,
      button: F.reply,
      async enter(ctx) {
        light("lock");
        flow.active(["api", "keys"]);
        panel.innerHTML = `${label(F.recordLabel)}${record("processing")}`;
        await ctx.wait(900);
        panel.insertAdjacentHTML("beforeend", ledger(1));
        await ctx.wait(900);
        panel.firstElementChild!.nextElementSibling!.outerHTML = record("done");
      },
    },
    {
      pending: F.replying,
      caption: F.lost,
      button: F.retrySame,
      async enter(ctx) {
        light("reply");
        flow.active("api");
        panel.innerHTML = `${label(F.recordLabel)}${record("done")}${ledger(1)}`;
        await flow.move(ctx, "api", "app", "201 Created", "bad");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", row(false, "x", F.reset));
      },
    },
    {
      pending: F.retrying,
      caption: F.replayed,
      button: F.startOver,
      async enter(ctx) {
        light("retry");
        flow.active("app");
        panel.innerHTML = order(KEY);
        await flow.move(ctx, "app", "api", "POST /payments", "token");
        flow.active("api");
        light("hit");
        await flow.move(ctx, "api", "keys", `GET ${shortKey(KEY)}`);
        flow.active("keys");
        panel.insertAdjacentHTML("beforeend", row(true, "check", F.found));
        await flow.move(ctx, "api", "app", `201 · ${T.methods.replayed}`, "ok");
        flow.active("app");
        panel.innerHTML = `${label(T.page.response)}${responseHtml({ status: 201, text: "Created", charge: CHARGE, replayed: true })}${ledger(1)}${row(true, "check", F.oneCharge)}`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Send it yourself ---------- */
{
  const S = T.store;
  const api = newApi();
  const keyInput = byId("ip-key") as HTMLInputElement;
  const resEl = byId("ip-res");
  const keysEl = byId("ip-keys");
  const ledgerEl = byId("ip-ledger");
  const totalEl = byId("ip-total");
  const status = byId("ip-status");
  let amount = 20;
  // Which charge belongs to which key, for the ledger
  const keyOf = new Map<string, string>();

  const good: Record<Outcome, boolean> = { nokey: false, new: true, replay: true, conflict: true, mismatch: false };
  const icon: Record<Outcome, IconName> = { nokey: "warning", new: "check", replay: "repeat", conflict: "lock", mismatch: "x" };
  const say = (ok: boolean, ic: IconName, text: string) => {
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(ic)}${esc(text)}`;
  };

  function paint() {
    keysEl.innerHTML = api.keys.size
      ? [...api.keys.values()]
          .map(
            (r) => `<div class="ip-row">
              <span class="ip-k">${esc(shortKey(r.key))}</span>
              <span class="ip-h">${r.hash}</span>
              <span class="${r.state === "done" ? "ip-ok" : "ip-warn"}">${S.states[r.state]}</span>
              <span class="ip-r">${r.response ? `${r.response.status} · ${r.response.charge!.id}` : "-"}</span>
            </div>`,
          )
          .join("")
      : `<p class="ip-empty">${S.none}</p>`;
    ledgerEl.innerHTML = api.ledger.length
      ? api.ledger
          .map((c) => `<div class="ip-row ip-charge"><span class="ip-k">${c.id}</span><span>$${c.amount}</span><span class="ip-muted">${esc(keyOf.get(c.id) ?? S.noKey)}</span></div>`)
          .join("")
      : `<p class="ip-empty">${S.noCharges}</p>`;
    const sum = api.ledger.reduce((a, c) => a + c.amount, 0);
    totalEl.textContent = api.ledger.length ? S.total(api.ledger.length, sum) : "";
  }
  const tagCharge = (key: string, r: Response) => {
    if (r.charge && key && !r.replayed) keyOf.set(r.charge.id, shortKey(key));
  };

  byId("ip-new").addEventListener("action", () => {
    keyInput.value = uuid4();
    flash(keyInput);
  });
  byId("ip-amount").addEventListener("valuechange", (e) => {
    amount = Number((e as CustomEvent<{ value: string | null }>).detail.value ?? amount);
  });

  byId("ip-send").addEventListener("action", () => {
    const key = keyInput.value.trim();
    const r = send(api, key, amount);
    tagCharge(key, r.response);
    resEl.innerHTML = responseHtml(r.response);
    paint();
    say(good[r.outcome], icon[r.outcome], S.outcome[r.outcome]);
    lightCode("handle", r.outcome);
    flash(ledgerEl);
  });

  byId("ip-race").addEventListener("action", () => {
    const key = keyInput.value.trim();
    // Both arrive before either finishes: the first locks the key, then the second checks it
    const a = begin(api, key, amount);
    const b = begin(api, key, amount);
    const ra = a.outcome === "new" ? finish(api, a.rec!, amount) : a.response!;
    const rb = b.outcome === "new" ? finish(api, b.rec!, amount) : b.response!;
    tagCharge(key, ra);
    tagCharge(key, rb);
    resEl.innerHTML = `${label(S.first)}${responseHtml(ra)}<div style="margin-top:12px">${label(S.second)}</div>${responseHtml(rb)}`;
    paint();
    if (a.outcome === "new" && b.outcome === "conflict") say(true, "lock", S.raced);
    else say(good[b.outcome], icon[b.outcome], S.outcome[b.outcome]);
    lightCode("handle", [a.outcome, b.outcome]);
  });

  paint();
  say(true, "inbox", S.start);
  status.className = "status";
}

/* ---------- 03 Same request, sent again ---------- */
{
  const M = T.methods;
  const sendsEl = byId("op-sends");
  const timesVal = byId("op-times-val");
  const status = byId("op-status");
  const note = byId("op-note");
  let op: Op = "put";
  let times = 1;

  const qtyText = (q: number | null) => (q === null ? M.gone : `qty ${q}`);

  function paint() {
    const sent = repeat(op, times);
    timesVal.textContent = `${times}×`;
    sendsEl.innerHTML =
      `<li><span class="ip-n">0</span><span class="ip-muted">-</span><span>${M.start}</span></li>` +
      sent
        .map(
          (s, k) =>
            `<li><span class="ip-n">#${k + 1}</span><span class="${s.status.startsWith("404") ? "ip-warn" : "ip-ok"}">${s.status}${s.replayed ? ` · ${M.replayed}` : ""}</span><span>${qtyText(s.qty)}</span></li>`,
        )
        .join("");
    const same = sent[sent.length - 1].qty === sent[0].qty;
    if (times === 1) {
      status.className = "status";
      status.textContent = M.once;
    } else {
      status.className = `status ${same ? "ok" : "bad"}`;
      status.innerHTML = same ? `${svg("check")}${M.sameAsOnce}` : `${svg("x")}${M.drifts(times)}`;
    }
    note.hidden = !(op === "delete" && times > 1);
    lightCode("methods", op);
  }

  byId("op-input").addEventListener("valuechange", (e) => {
    op = ((e as CustomEvent<{ value: string | null }>).detail.value ?? op) as Op;
    paint();
  });
  byId("op-times").addEventListener("valuechange", (e) => {
    times = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  paint();
}
