import "@ui-sdk/web/field";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { copy } from "./copy";

const T = pick(copy);
const F = T.flow;
const byId = (id: string) => document.getElementById(id)!;
const n = (v: number) => formatNumber(v);
const row = (ok: boolean, text: string, d = 0) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms">${svg(ok ? "check" : "x")}<span>${text}</span></div>`;

/* ---------- 01 One question, two tool calls ---------- */
{
  type Kind = "tool" | "user" | "call" | "result" | "answer";
  type Msg = { kind: Kind; text: string; tokens: number };

  // Token counts are made up but in proportion: a definition is a few hundred, a row of JSON about 40.
  const ROWS = 240;
  const DEFS: Msg[] = [
    { kind: "tool", text: F.toolDef("find_customer"), tokens: 320 },
    { kind: "tool", text: F.toolDef("list_orders"), tokens: 410 },
    { kind: "tool", text: F.toolDef("send_email"), tokens: 380 },
  ];
  const QUESTION: Msg = { kind: "user", text: F.question, tokens: 14 };
  const CALL1: Msg = { kind: "call", text: `find_customer({"name":"Ana"})`, tokens: 22 };
  const RESULT1: Msg = { kind: "result", text: `{"id":"c_481","name":"Ana Putri","city":"Bandung"}`, tokens: 45 };
  const CALL2: Msg = { kind: "call", text: `list_orders({"customer_id":"c_481","year":2026})`, tokens: 30 };
  const RESULT2: Msg = { kind: "result", text: F.rowsBack(ROWS), tokens: ROWS * 40 };
  const ANSWER: Msg = { kind: "answer", text: F.answerText, tokens: 9 };
  const ALL = [...DEFS, QUESTION, CALL1, RESULT1, CALL2, RESULT2, ANSWER];
  const FULL = ALL.reduce((s, m) => s + m.tokens, 0);
  const sum = (msgs: Msg[]) => msgs.reduce((s, m) => s + m.tokens, 0);

  // What the context holds after each part of the walk, and what the model has read so far.
  const S1 = [...DEFS, QUESTION];
  const S2 = [...S1, CALL1];
  const S3 = [...S2, RESULT1];
  const S4 = [...S3, CALL2];
  const S5 = [...S4, RESULT2];
  const S6 = [...S5, ANSWER];
  const READ1 = sum(S1);
  const READ2 = READ1 + sum(S3);
  const READ3 = READ2 + sum(S5);

  const root = byId("flow-tools");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (tools: string | null, agent: string | string[] | null) => {
    lightCode("tools", tools);
    lightCode("agent", agent);
  };

  // The context as a stacked bar (one segment per message) and a list. `fresh` messages fade in.
  function render(msgs: Msg[], read: number, fresh = 0) {
    const total = sum(msgs);
    const firstNew = msgs.length - fresh;
    const bar = msgs.map((m) => `<i class="tc-seg ${m.kind}" style="width:${(m.tokens / FULL) * 100}%"></i>`).join("");
    const list = msgs.length
      ? msgs
          .map(
            (m, i) =>
              `<div class="tc-msg ${m.kind}${i >= firstNew ? " reveal" : ""}"${i >= firstNew ? ` style="--d:${(i - firstNew) * 140}ms"` : ""}><span class="r">${F.roles[m.kind]}</span><span class="t">${esc(m.text)}</span><span class="k">${n(m.tokens)}</span></div>`,
          )
          .join("")
      : `<p class="tc-empty">${F.empty}</p>`;
    panel.innerHTML = `${label(F.context, ` <b>${F.tokens(n(total))}</b>`)}
      <div class="tc-bar" data-bar>${bar}</div>
      <p class="tc-read">${F.readSoFar(n(read))}</p>
      <div class="tc-msgs">${list}</div>`;
  }

  async function send(ctx: Ctx, from: string, to: string, text: string, kind: "" | "token" | "ok" = "") {
    flow.active(from);
    await flow.move(ctx, from, to, text, kind);
    flow.active(to);
  }

  const steps: Step[] = [
    {
      caption: F.ask,
      button: F.send,
      enter() {
        light(null, null);
        flow.active("you");
        render([], 0);
      },
    },
    {
      pending: F.sending,
      caption: F.packed,
      button: F.reply,
      async enter(ctx) {
        light(null, null);
        render([], 0);
        await send(ctx, "you", "app", F.chipQuestion);
        light("tools", null);
        render(S1, 0, S1.length);
        await ctx.wait(900);
        light("tools", "ask");
        await send(ctx, "app", "model", F.tokens(n(READ1)), "token");
        render(S1, READ1);
      },
    },
    {
      pending: F.thinking,
      caption: F.callOne,
      button: F.run,
      async enter(ctx) {
        light(null, "ask");
        render(S1, READ1);
        await send(ctx, "model", "app", "find_customer", "token");
        light(null, "call");
        render(S2, READ1, 1);
      },
    },
    {
      pending: F.running,
      caption: F.resultOne,
      button: F.sendBack,
      async enter(ctx) {
        light(null, "run");
        render(S2, READ1);
        await send(ctx, "app", "server", "find_customer");
        await send(ctx, "server", "app", "Ana Putri", "ok");
        light(null, "push");
        render(S3, READ1, 1);
      },
    },
    {
      pending: F.thinking,
      caption: F.callTwo,
      button: F.run,
      async enter(ctx) {
        light(null, "ask");
        render(S3, READ1);
        await send(ctx, "app", "model", F.tokens(n(sum(S3))), "token");
        render(S3, READ2);
        await send(ctx, "model", "app", "list_orders", "token");
        light(null, "call");
        render(S4, READ2, 1);
      },
    },
    {
      pending: F.running,
      caption: F.resultTwo,
      button: F.sendBack,
      async enter(ctx) {
        light(null, "run");
        render(S4, READ2);
        await send(ctx, "app", "server", "list_orders");
        await send(ctx, "server", "app", F.chipRows(ROWS), "ok");
        light(null, "push");
        render(S5, READ2, 1);
        flash(panel.querySelector("[data-bar]"));
      },
    },
    {
      pending: F.thinking,
      caption: () => F.answered(n(sum(S5))),
      button: F.startOver,
      async enter(ctx) {
        light(null, "ask");
        render(S5, READ2);
        await send(ctx, "app", "model", F.tokens(n(sum(S5))), "token");
        render(S5, READ3);
        await send(ctx, "model", "app", "240", "ok");
        light(null, ["ask", "done"]);
        flow.active(["app", "you"]);
        render(S6, READ3, 1);
        panel.insertAdjacentHTML("beforeend", row(false, F.counted, 300) + row(false, F.rereads(n(READ3)), 500) + row(false, F.ride, 700));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Where the tokens go ---------- */
{
  const WINDOW = 200_000;
  const PER_TOOL = 350;
  const PER_ROW = 40;
  const CHAT = 100; // the question and the model's own short replies
  const state = { tools: 10, rows: 50, calls: 3 };
  const status = byId("tc-status");
  const why = byId("tc-why");
  const defsBar = byId("tc-bar-defs");
  const resBar = byId("tc-bar-res");
  let last = "";

  function paint() {
    const defs = state.tools * PER_TOOL;
    const results = state.calls * state.rows * PER_ROW;
    const end = defs + CHAT + results;
    // The model is called once per tool call plus once to answer, and each call reads everything so far.
    const read = (state.calls + 1) * (defs + CHAT) + (state.rows * PER_ROW * state.calls * (state.calls + 1)) / 2;
    const d = Math.min(1, defs / WINDOW);
    const r = Math.min(1 - d, results / WINDOW);
    defsBar.style.transform = `scaleX(${d})`;
    resBar.style.transform = `translateX(${d * 100}%) scaleX(${r})`;
    byId("tc-tools-now").textContent = n(state.tools);
    byId("tc-rows-now").textContent = n(state.rows);
    byId("tc-calls-now").textContent = n(state.calls);
    byId("tc-defs").textContent = n(defs);
    byId("tc-res").textContent = n(results);
    byId("tc-end").textContent = n(end);
    byId("tc-read").textContent = n(read);

    const pct = Math.round((end / WINDOW) * 100);
    const over = end > WINDOW;
    if (over) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${T.budget.over}`;
    } else if (pct >= 50) {
      status.className = "status tc-warn";
      status.innerHTML = `${svg("warning")}${T.budget.heavy(pct)}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.budget.fits(Math.max(pct, 1))}`;
    }
    why.textContent = defs >= results ? T.budget.defsFirst : T.budget.resultsFirst;

    const key = over ? "over" : pct >= 50 ? "heavy" : "fits";
    if (key !== last) {
      lightCode("budget", over ? ["defs", "results", "over"] : ["defs", "results"]);
      if (last) flash(status);
      last = key;
    }
  }

  const bind = (id: string, key: keyof typeof state) =>
    byId(id).addEventListener("valuechange", (e) => {
      state[key] = Number((e as CustomEvent<{ value: number }>).detail.value);
      paint();
    });
  bind("tc-tools", "tools");
  bind("tc-rows", "rows");
  bind("tc-calls", "calls");
  paint();
}
