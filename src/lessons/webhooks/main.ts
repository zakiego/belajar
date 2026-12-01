import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import { EVENT, RAW, SECRET, T0, hmacHex, signHeader, v1Of } from "./hmac";

const byId = (id: string) => document.getElementById(id)!;
const row = (pass: boolean, text: string, cls = "") => `<div class="check-row ${pass ? "ok" : "bad"} ${cls}">${svg(pass ? "check" : "x")}${text}</div>`;

/* ---------- 01 Polling, then a webhook ---------- */
{
  const root = byId("flow-poll");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { endpoint: "" };
  const light = (tag: string | string[] | null) => {
    lightCode("poll", tag);
    lightCode("hook", tag);
  };
  const input = () => panel.querySelector("input");
  const target = () => {
    try {
      const u = new URL(state.endpoint);
      return { host: u.host || "shop.test", path: u.pathname || "/" };
    } catch {
      return { host: "shop.test", path: "/webhooks" };
    }
  };

  const POLLS = [
    { at: "12:00:00", req: "GET /payments", res: "[ ]", ok: false },
    { at: "12:00:30", req: "GET /payments", res: "1 payment", ok: true },
  ];
  const pollLog = (n: number) =>
    `${label("Your polls", " <b>every 30 s</b>")}<div class="wh-log">${POLLS.slice(0, n)
      .map((p) => `<div class="${p.ok ? "ok" : ""}"><span class="t">${p.at}</span><span>${p.req}</span><span class="r">${p.res}</span></div>`)
      .join("")}${n ? "" : `<div><span class="t">--:--:--</span><span class="muted">No requests yet</span><span></span></div>`}</div>`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: "Your server needs to know the moment a customer pays",
      button: "Poll the provider",
      enter() {
        light(null);
        flow.active("server");
        panel.innerHTML = `${label("The job")}<p style="margin:0">Mark the order paid as soon as the payment goes through</p>`;
      },
    },
    {
      pending: "Asking…",
      caption: "Polling: you ask, and most answers are empty",
      button: "Ask again",
      async enter(ctx) {
        light("poll");
        flow.active("server");
        panel.innerHTML = pollLog(0);
        await flow.move(ctx, "server", "provider", "anything new?");
        flow.active("provider");
        await flow.move(ctx, "provider", "server", "[ ]");
        flow.active("server");
        panel.innerHTML = pollLog(1);
      },
    },
    {
      pending: "Waiting…",
      caption: "You only find out on the next poll, not when it happened",
      button: "Try a webhook",
      async enter(ctx) {
        light("poll");
        flow.active("customer");
        panel.innerHTML = pollLog(1);
        await flow.move(ctx, "customer", "provider", "pays $42", "ok");
        flow.active("provider");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row reveal">${svg("clock")}Paid at 12:00:04. Your server doesn't know yet</div>`);
        await ctx.wait(900);
        flow.active("server");
        await flow.move(ctx, "server", "provider", "anything new?");
        flow.active("provider");
        await flow.move(ctx, "provider", "server", "1 payment", "token");
        flow.active("server");
        light(["poll", "found"]);
        panel.innerHTML = `${pollLog(2)}${row(false, "Found out 26 s late, after 2 requests", "reveal")}`;
      },
    },
    {
      caption: "Give the provider a URL it can call",
      button: "Register it",
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("server");
        panel.innerHTML = `${label("Your webhook endpoint")}
          <ui-field class="field"><ui-field-label>URL</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="url" inputmode="url" value="${esc(state.endpoint)}" placeholder="https://shop.test/webhooks" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.endpoint = el.value.trim()));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: "Registering…",
      caption: "The provider saves your URL and hands back a shared secret",
      button: "A customer pays",
      async enter(ctx) {
        light("register");
        flow.active("server");
        panel.innerHTML = `${label("Request", " <b>POST /webhook_endpoints</b>")}<pre class="json">${jsonHtml({ url: state.endpoint, events: ["payment.succeeded"] })}</pre>`;
        await flow.move(ctx, "server", "provider", "register URL");
        flow.active("provider");
        panel.innerHTML = `${label("Response")}<pre class="json">${jsonHtml({ id: "we_1", url: state.endpoint, secret: SECRET }, "secret")}</pre>`;
        await flow.move(ctx, "provider", "server", "secret", "token");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("key")}Both sides keep the secret. It never travels again</div>`);
      },
    },
    {
      pending: "Paying…",
      caption: "The provider calls your URL the moment it happens",
      button: "Reply 200",
      async enter(ctx) {
        light("receive");
        flow.active("customer");
        const header = await ctx.run(signHeader(T0, RAW));
        const { host, path } = target();
        panel.innerHTML = `${label("Customer")}<p class="mono" style="margin:0">Pays $42.00 at 12:00:04</p>`;
        await flow.move(ctx, "customer", "provider", "pays $42", "ok");
        flow.active("provider");
        const wire = `POST ${esc(path)} HTTP/1.1\nHost: ${esc(host)}\nContent-Type: application/json\n<span class="hl">Webhook-Signature: ${esc(short(header, 30))}</span>\n\n${esc(RAW)}`;
        panel.innerHTML = `${label("Webhook request", `<a href="#signature">Check the signature ↓</a>`)}<pre class="wh-wire">${wire}</pre>`;
        await flow.move(ctx, "provider", "server", "payment.succeeded", "token");
        flow.active("server");
      },
    },
    {
      pending: "Replying…",
      caption: "Reply 2xx fast and do the slow work later",
      button: "Start over",
      async enter(ctx) {
        light("ack");
        flow.active("server");
        panel.innerHTML = `${label("Your server")}${row(true, "Signature checked, event queued", "reveal")}`;
        await flow.move(ctx, "server", "provider", "200 OK", "ok");
        flow.active("provider");
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">polling</span><span class="val">2 requests, 26 s late</span></div>
            <div><span class="lab">webhook</span><span class="val wh-good">1 request, 0 s late</span></div>
          </div>`,
        );
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Signature ---------- */
{
  type BodyKind = "same" | "edited" | "pretty";
  const secretIn = byId("sig-secret") as HTMLInputElement;
  const bodyPick = byId("sig-body");
  const headerEl = byId("sig-header");
  const rawEl = byId("sig-raw");
  const gotEl = byId("sig-got");
  const expEl = byId("sig-expected");
  const status = byId("sig-status");
  const editedRaw = RAW.replace('"amount":4200', '"amount":420000');
  const BODIES: Record<BodyKind, { raw: string; html: string; why: string }> = {
    same: { raw: RAW, html: esc(RAW), why: "" },
    edited: { raw: editedRaw, html: esc(editedRaw).replace("420000", `<span class="hl">420000</span>`), why: "the body changed after signing" },
    pretty: { raw: JSON.stringify(EVENT, null, 2), html: esc(JSON.stringify(EVENT, null, 2)), why: "same data, but different bytes" },
  };
  const headerP = signHeader(T0, RAW);
  let body: BodyKind = "same";
  let seq = 0;

  async function paint(flashIt = false) {
    const id = ++seq;
    const header = await headerP;
    const secret = secretIn.value;
    const b = BODIES[body];
    const expected = secret ? await hmacHex(secret, `${T0}.${b.raw}`) : null;
    if (id !== seq) return;
    const v1 = v1Of(header);
    headerEl.textContent = `t=${T0},v1=${short(v1, 24)}`;
    rawEl.innerHTML = b.html;
    gotEl.textContent = v1;

    if (expected === null) {
      expEl.className = "val muted";
      expEl.textContent = "needs your secret";
      status.className = "status";
      status.textContent = "Write the secret to check this request";
      lightCode("sign", "sign");
      lightCode("verify", null);
      return;
    }
    const ok = expected === v1;
    expEl.className = `val${ok ? " wh-good" : " bad"}`;
    expEl.textContent = expected;
    if (flashIt) flash(expEl);
    const why = secret !== SECRET ? "wrong secret, so the HMAC differs" : b.why;
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = ok ? `${svg("check")}200: it's from the provider, unchanged` : `${svg("x")}400: ${why}`;
    lightCode("sign", null);
    lightCode("verify", ok ? ["parse", "hmac", "compare", "ok"] : ["parse", "hmac", "compare", "bad"]);
  }

  secretIn.addEventListener("input", () => paint(true));
  bodyPick.addEventListener("valuechange", (e) => {
    body = ((e as CustomEvent<{ value: string | null }>).detail.value ?? body) as BodyKind;
    paint(true);
    flash(rawEl);
  });
  paint();
}

/* ---------- 03 Retries and dedupe ---------- */
{
  const root = byId("flow-retry");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (retry: string | string[] | null, server: string | string[] | null) => {
    lightCode("retry", retry);
    lightCode("dedupe", server);
  };
  const ATTEMPTS = [
    { at: "12:00:04", res: "503", ok: false },
    { at: "12:01:04", res: "timed out", ok: false },
    { at: "12:06:04", res: "200 OK", ok: true },
  ];
  const attempts = (n: number) =>
    `${label("Delivery attempts", ` <b>${EVENT.id}</b>`)}<div class="wh-log">${ATTEMPTS.slice(0, n)
      .map((a, i) => `<div class="${a.ok ? "ok" : "bad"}"><span class="t">#${i + 1}</span><span>${a.at}</span><span class="r">${a.res}</span></div>`)
      .join("")}</div>`;

  const steps: Step[] = [
    {
      caption: "Your server is down for a deploy. The event goes out anyway",
      button: "Deliver it",
      enter() {
        light(null, null);
        flow.active("provider");
        panel.innerHTML = `${label("Event")}<pre class="json">${jsonHtml({ id: EVENT.id, type: EVENT.type, amount: EVENT.data.amount })}</pre>
          <p class="note">${svg("warning")}Your server is restarting</p>`;
      },
    },
    {
      pending: "Delivering…",
      caption: "No 2xx, so the provider schedules a retry",
      button: "Retry in 1 min",
      async enter(ctx) {
        light(["retry", "deliver"], null);
        flow.active("provider");
        panel.innerHTML = attempts(0);
        await flow.move(ctx, "provider", "server", EVENT.id, "token");
        await flow.move(ctx, "server", "provider", "503", "bad");
        panel.innerHTML = attempts(1);
      },
    },
    {
      pending: "Retrying…",
      caption: "You did the work but replied after the timeout, so it counts as failed",
      button: "Retry in 5 min",
      async enter(ctx) {
        light(["retry", "deliver"], null);
        flow.active("provider");
        panel.innerHTML = attempts(1);
        await flow.move(ctx, "provider", "server", EVENT.id, "token");
        flow.active("server");
        light(["retry", "deliver"], "work");
        panel.insertAdjacentHTML("beforeend", row(true, "Order fulfilled, receipt emailed", "reveal"));
        await flow.move(ctx, "server", "db", `save ${EVENT.id}`);
        flow.active(["server", "db"]);
        light(["retry", "deliver"], ["work", "late"]);
        await flow.move(ctx, "server", "provider", "200, 12 s later", "bad");
        flow.active("provider");
        panel.innerHTML = `${attempts(2)}${row(true, "Order fulfilled, receipt emailed")}${row(false, "Took 12 s. The provider stopped waiting at 10 s", "reveal")}`;
      },
    },
    {
      pending: "Retrying…",
      caption: "Same event id again. Your database says you've handled it",
      button: "Reply 200",
      async enter(ctx) {
        light(["retry", "deliver"], null);
        flow.active("provider");
        panel.innerHTML = attempts(2);
        await flow.move(ctx, "provider", "server", EVENT.id, "token");
        flow.active("server");
        light(["retry", "deliver"], "seen");
        await flow.move(ctx, "server", "db", `seen ${EVENT.id}?`);
        flow.active("db");
        await flow.move(ctx, "db", "server", "yes", "ok");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", row(true, "Already handled, so skip the work", "reveal"));
      },
    },
    {
      pending: "Replying…",
      caption: "The 200 stops the retries. The customer got one email",
      button: "Start over",
      async enter(ctx) {
        light("done", "skip");
        flow.active("server");
        panel.innerHTML = `${attempts(2)}${row(true, "Already handled, so skip the work")}`;
        await flow.move(ctx, "server", "provider", "200 OK", "ok");
        flow.active("provider");
        panel.innerHTML = `${attempts(3)}${row(true, "Three deliveries, one order, one email", "reveal")}`;
      },
    },
  ];
  const r = runner(root, steps, {
    scene(i) {
      flow.node("server").toggleAttribute("data-dim", i <= 1);
    },
  });
  r.go(0);
}

/* ---------- 04 Replay window ---------- */
{
  const slider = byId("age-slider");
  const pick = byId("age-t");
  const clock = byId("age-now");
  const rowsEl = byId("age-rows");
  const checksEl = byId("age-checks");
  const status = byId("age-status");
  const LIMIT = 5;
  const headerP = signHeader(T0, RAW);
  let age = 0;
  let changed = false;
  let seq = 0;
  let first = true;

  async function paint() {
    const id = ++seq;
    const now = T0 + age * 60;
    const t = changed ? now : T0;
    const [header, expected] = await Promise.all([headerP, hmacHex(SECRET, `${t}.${RAW}`)]);
    if (id !== seq) return;
    const v1 = v1Of(header);
    const sig = expected === v1;
    const secs = now - t;
    const fresh = secs <= LIMIT * 60;
    const ok = sig && fresh;

    clock.innerHTML = `${age} <small>min</small>`;
    rowsEl.innerHTML = `
      <div><span class="lab">header</span><span class="val">t=<span class="${changed && age ? "wh-bad" : ""}">${t}</span>,v1=${short(v1, 16)}</span></div>
      <div><span class="lab">now</span><span class="val">${now}</span></div>
      <div><span class="lab">age</span><span class="val${sig && !fresh ? " bad" : ""}">${secs} s</span></div>`;
    checksEl.innerHTML =
      row(sig, sig ? "Signature matches" : "Signature fails: t was part of what got signed") +
      (sig ? row(fresh, fresh ? `Signed ${age} min ago, inside the ${LIMIT} min window` : `Signed ${age} min ago, older than ${LIMIT} min`) : "");
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = ok ? `${svg("check")}200 accepted` : `${svg("x")}400 rejected: ${sig ? "too old" : "bad signature"}`;
    if (!first) flash(rowsEl);
    first = false;
    lightCode("replay", !sig ? ["sig", "sigbad"] : fresh ? ["sig", "age", "ok"] : ["sig", "age", "old"]);
  }

  slider.addEventListener("valuechange", (e) => {
    age = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  pick.addEventListener("valuechange", (e) => {
    changed = (e as CustomEvent<{ value: string | null }>).detail.value === "now";
    paint();
  });
  paint();
}
