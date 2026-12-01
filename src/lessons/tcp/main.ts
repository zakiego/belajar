import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label } from "../../kit/util";
import { MSS, ackFor, byteLength, endSeq, firstMissing, randomSeq, showData, split, type Seg } from "./segments";
import { copy } from "./copy";

const T = pick(copy);
const H = T.handshake;
const L = T.loss;
const byId = (id: string) => document.getElementById(id)!;
const MIN_BYTES = 9;
const MAX_BYTES = 24;
const STAGGER = 800;

// One segment box: its sequence number on top, its bytes below.
const segBox = (s: Seg, cls = "", hideData = false) =>
  `<div class="seg ${cls}" data-i="${s.n - 1}"><span class="sq">${s.seq}</span><span class="d">${hideData ? "" : showData(s.text)}</span></div>`;
const segRow = (segs: Seg[], cls: (i: number) => string, hideData: (i: number) => boolean = () => false) =>
  `<div class="segs" style="--n:${Math.min(segs.length, 6)}">${segs.map((s, i) => segBox(s, cls(i), hideData(i))).join("")}</div>`;

// Like flow.move, but the packet stops at a middle node and falls away there.
async function dropMove(ctx: Ctx, root: HTMLElement, from: string, at: string, text: string) {
  const flowEl = root.querySelector<HTMLElement>("[data-flow]")!;
  const center = (n: string) => {
    const t = flowEl.querySelector(`[data-node="${n}"] .node-tile`)!.getBoundingClientRect();
    return t.left + t.width / 2 - flowEl.getBoundingClientRect().left;
  };
  const a = center(from);
  const b = center(at);
  const chip = document.createElement("span");
  chip.className = "packet bad";
  chip.textContent = text;
  flowEl.append(chip);
  const tr = (x: number, y = 0) => `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  try {
    await ctx.animate(
      chip,
      [
        { transform: tr(a), opacity: 0 },
        { transform: tr(a), opacity: 1, offset: 0.1 },
        { transform: tr(b), opacity: 1, offset: 0.7 },
        { transform: tr(b, 16), opacity: 0 },
      ],
      { duration: 2400, easing: "cubic-bezier(0.37, 0, 0.63, 1)", fill: "forwards" },
    );
  } finally {
    chip.remove();
  }
}

/* ---------- 01 Three-way handshake ---------- */
{
  const root = byId("flow-handshake");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { x: 0, y: 0 };
  const light = (tag: string | null) => {
    lightCode("app", tag);
    lightCode("handshake", tag);
  };
  const states = (client: string, server: string) =>
    `<div class="compare tcp-states" data-states><div><span class="lab">${H.client}</span><span class="val">${client}</span></div><div><span class="lab">${H.server}</span><span class="val">${server}</span></div></div>`;
  const setStates = (client: string, server: string) => {
    const el = panel.querySelector("[data-states]");
    if (el) el.outerHTML = states(client, server);
  };
  const segment = (dir: string, obj: Record<string, unknown>, hl: string | null) =>
    `${label(H.segment, ` <b>${dir}</b>`)}<pre class="json">${jsonHtml(obj, hl)}</pre>`;

  const steps: Step[] = [
    {
      caption: H.listening,
      button: H.sendSyn,
      enter() {
        light(null);
        flow.active("server");
        state.x = randomSeq();
        state.y = randomSeq();
        panel.innerHTML = `${label(H.goal)}<p style="margin:0 0 4px">${H.goalText}</p>${states("CLOSED", "LISTEN")}`;
      },
    },
    {
      pending: H.sendingSyn,
      caption: H.picksX,
      button: H.serverAnswers,
      async enter(ctx) {
        light("syn");
        flow.active("client");
        panel.innerHTML = segment(H.clientToServer, { flags: "SYN", seq: state.x }, "seq") + states("SYN_SENT", "LISTEN");
        await flow.move(ctx, "client", "server", `SYN seq=${state.x}`);
        flow.active("server");
      },
    },
    {
      pending: H.answering,
      caption: H.confirmsX,
      button: H.sendAck,
      async enter(ctx) {
        light("synack");
        flow.active("server");
        panel.innerHTML = segment(H.serverToClient, { flags: "SYN+ACK", seq: state.y, ack: state.x + 1 }, "ack") + states("SYN_SENT", "SYN_RECEIVED");
        await flow.move(ctx, "server", "client", `SYN+ACK ack=${state.x + 1}`, "token");
        flow.active("client");
      },
    },
    {
      pending: H.confirming,
      caption: H.confirmsY,
      button: H.sendData,
      async enter(ctx) {
        light("ack");
        flow.active("client");
        panel.innerHTML = segment(H.clientToServer, { flags: "ACK", seq: state.x + 1, ack: state.y + 1 }, "ack") + states("ESTABLISHED", "SYN_RECEIVED");
        await flow.move(ctx, "client", "server", `ACK ack=${state.y + 1}`, "ok");
        flow.active(["client", "server"]);
        setStates("ESTABLISHED", "ESTABLISHED");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${H.bothKnow}</div>`);
      },
    },
    {
      pending: H.sendingData,
      caption: H.dataCounts,
      button: H.startOver,
      async enter(ctx) {
        light("data");
        flow.active("client");
        const data = "GET /";
        const seq = state.x + 1;
        panel.innerHTML = segment(H.clientToServer, { seq, data }, "seq");
        await flow.move(ctx, "client", "server", `seq=${seq} "${data}"`);
        flow.active("server");
        const ack = seq + data.length;
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${segment(H.serverToClient, { flags: "ACK", ack }, "ack")}</div>`,
        );
        await flow.move(ctx, "server", "client", `ACK ack=${ack}`, "ok");
        flow.active("client");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${H.allArrived(data.length)}</div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Lose a segment ---------- */
{
  const root = byId("flow-loss");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { message: "", segs: [] as Seg[], drop: 2 };
  const light = (sender: string | string[] | null, receiver: string | string[] | null) => {
    lightCode("sender", sender);
    lightCode("receiver", receiver);
  };
  const input = () => panel.querySelector("input");
  const lost = () => state.segs[state.drop - 1];
  const lostIndex = () => state.drop - 1;
  // Every segment but the lost one arrives, in order, and each gets an ACK.
  const acks = () => {
    const got = new Set<number>();
    return state.segs.flatMap((_, i) => {
      if (i === lostIndex()) return [];
      got.add(i);
      return [ackFor(state.segs, got)];
    });
  };
  // ACKs that repeat the one already sent. Losing the first segment repeats the handshake's ACK.
  const dups = () => acks().filter((a) => a === lost().seq).length - (state.drop > 1 ? 1 : 0);
  const fast = () => dups() >= 3;

  const validity = (el: HTMLInputElement) => {
    const n = byteLength(el.value);
    el.setCustomValidity(
      !n ? "" : n < MIN_BYTES ? L.atLeast(MIN_BYTES) : n > MAX_BYTES ? L.keepTo(MAX_BYTES) : "",
    );
  };
  const senderRow = (lostMark: boolean) =>
    `${label(L.sender, ` <b>${L.seqHint}</b>`)}${segRow(state.segs, (i) => (lostMark && i === lostIndex() ? "lost" : ""))}`;
  const receiverRow = (got: Set<number>, resent = false) =>
    `<div style="margin-top:16px">${label(L.receiver)}${segRow(
      state.segs,
      (i) => (got.has(i) ? (resent && i === lostIndex() ? "got resent" : "got") : "slot"),
      (i) => !got.has(i),
    )}</div>`;
  const fillSlot = (i: number, cls = "got") => {
    const el = panel.querySelectorAll<HTMLElement>(".segs")[1]?.querySelector<HTMLElement>(`[data-i="${i}"]`);
    if (!el) return;
    el.className = `seg ${cls}`;
    el.querySelector(".d")!.innerHTML = showData(state.segs[i].text);
    flash(el);
  };
  const allBut = () => new Set(state.segs.map((_, i) => i).filter((i) => i !== lostIndex()));

  let r: Runner;
  const steps: Step[] = [
    {
      caption: L.write,
      button: L.splitIt,
      validate: () => {
        const el = input()!;
        validity(el);
        return el.reportValidity();
      },
      enter() {
        light(null, null);
        flow.active("client");
        panel.innerHTML = `<ui-field class="field"><ui-field-label>${L.message}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.message)}" placeholder="${L.messagePlaceholder(MIN_BYTES)}" maxlength="${MAX_BYTES}" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => {
          state.message = el.value;
          validity(el);
        });
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      caption: L.cuts(MSS),
      button: L.send,
      enter() {
        light("split", null);
        flow.active("client");
        state.segs = split(state.message);
        if (state.drop > state.segs.length) state.drop = 2;
        const items = state.segs.map((s) => `<ui-segmented-control-item value="${s.n}">${s.n}</ui-segmented-control-item>`).join("");
        panel.innerHTML = `${senderRow(true)}
          <ui-field class="field" style="margin-top:20px"><ui-field-label>${L.networkLoses}</ui-field-label>
            <ui-segmented-control default-value="${state.drop}"><ui-segmented-control-indicator></ui-segmented-control-indicator>${items}</ui-segmented-control>
          </ui-field>`;
        panel.querySelector("ui-segmented-control")!.addEventListener("valuechange", (e) => {
          const v = Number((e as CustomEvent<{ value: string | null }>).detail.value);
          if (!v) return;
          state.drop = v;
          panel.querySelectorAll(".seg").forEach((el, i) => el.classList.toggle("lost", i === lostIndex()));
        });
      },
    },
    {
      pending: L.sending,
      caption: () => L.isLost(state.drop),
      button: L.seeAcks,
      async enter(ctx) {
        light("send", "recv");
        flow.active("client");
        panel.innerHTML = senderRow(true) + receiverRow(new Set());
        await Promise.all(
          state.segs.map(async (s, i) => {
            await ctx.wait(i * STAGGER);
            if (i === lostIndex()) {
              await dropMove(ctx, root, "client", "net", `seq ${s.seq}`);
              return;
            }
            await flow.move(ctx, "client", "server", `seq ${s.seq}`);
            ctx.check();
            fillSlot(i);
          }),
        );
        flow.active("server");
      },
    },
    {
      pending: L.answering,
      caption: () => (dups() > 0 ? L.asksAgain(lost().seq) : L.lastAsks(lost().seq)),
      button: L.resend,
      async enter(ctx) {
        light("ack", "ackout");
        flow.active("server");
        const list = acks();
        const repeatFrom = state.drop > 1 ? list.indexOf(lost().seq) + 1 : 0;
        const chips = list
          .map((a, k) => `<span class="ack reveal ${k >= repeatFrom && a === lost().seq ? "dup" : ""}" style="--d:${k * STAGGER}ms">ACK ${a}</span>`)
          .join("");
        panel.innerHTML = `${receiverRow(allBut())}<div style="margin-top:16px">${label(L.acksSent, ` <b>${L.nextByte}</b>`)}<div class="acks">${chips}</div></div>`;
        await Promise.all(
          list.map(async (a, k) => {
            await ctx.wait(k * STAGGER);
            await flow.move(ctx, "server", "client", `ACK ${a}`, k >= repeatFrom && a === lost().seq ? "bad" : "ok");
          }),
        );
        flow.active("client");
      },
    },
    {
      pending: L.resending,
      caption: () => (fast() ? L.threeRepeats : L.timerRunsOut),
      button: L.deliverIt,
      async enter(ctx) {
        const seq = lost().seq;
        light(fast() ? "fast" : "rto", "recv");
        flow.active("client");
        const nodes: PipeNode[] = fast()
          ? [{ k: L.repeatedAcks, v: `${seq} ×${dups()}` }, { op: L.fastRetransmit, icon: "repeat", dur: 1000, color: "var(--amber)" }, { k: L.resendKey, v: `seq ${seq}` }]
          : [{ k: L.waitingFor, v: L.ackPast(seq) }, { op: L.timeout, icon: "timer", dur: 1600, color: "var(--amber)" }, { k: L.resendKey, v: `seq ${seq}` }];
        const p = pipe(nodes);
        panel.innerHTML = `${label(L.sender)}${p.html}${receiverRow(allBut())}`;
        await ctx.wait(p.end + 200);
        await flow.move(ctx, "client", "server", `seq ${seq}`, "token");
        ctx.check();
        flow.active("server");
        fillSlot(lostIndex(), "got resent");
      },
    },
    {
      pending: L.delivering,
      caption: L.gapFilled,
      button: L.startOver,
      async enter(ctx) {
        light("done", ["fill", "ackout"]);
        flow.active("server");
        const all = new Set(state.segs.map((_, i) => i));
        const end = endSeq(state.segs);
        panel.innerHTML = `${receiverRow(all, true)}
          <div class="compare reveal" style="margin-top:16px">
            <div><span class="lab">${L.appReads}</span><span class="val">${showData(state.message)}</span></div>
            <div><span class="lab">ACK</span><span class="val">${end}</span></div>
          </div>`;
        await flow.move(ctx, "server", "client", `ACK ${end}`, "ok");
        flow.active("client");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${L.allBytes(byteLength(state.message))}</div>`);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 03 Out of order ---------- */
{
  const input = byId("ro-input") as HTMLInputElement;
  const arrivals = byId("ro-arrivals");
  const buffer = byId("ro-buffer");
  const readEl = byId("ro-read");
  const ackEl = byId("ro-ack");
  const status = byId("ro-status");
  const shuffleWrap = byId("ro-shuffle");
  let segs: Seg[] = [];
  let got = new Set<number>();

  function shuffledOrder() {
    const order = segs.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    // Always show at least one segment out of place.
    if (order.length > 1 && order.every((v, i) => v === i)) order.push(order.shift()!);
    return order;
  }

  function renderArrivals() {
    arrivals.innerHTML = shuffledOrder()
      .map((i) => {
        const s = segs[i];
        return `<ui-button data-i="${i}" focusable-when-disabled><button type="button" class="btn btn-secondary"><span class="sq">${s.seq}</span>${showData(s.text)}</button></ui-button>`;
      })
      .join("");
    arrivals.querySelectorAll<HTMLElement>("ui-button").forEach((wrap) => {
      wrap.addEventListener("action", () => deliver(Number(wrap.dataset.i), wrap));
    });
  }

  function paint(delivered: number | null = null, filled = false) {
    const next = firstMissing(segs, got);
    buffer.style.setProperty("--n", String(Math.min(Math.max(segs.length, 1), 6)));
    buffer.innerHTML = segs.map((s, i) => segBox(s, got.has(i) ? "got" : "slot", !got.has(i))).join("");
    readEl.innerHTML = showData(segs.slice(0, next).map((s) => s.text).join(""));
    ackEl.textContent = segs.length ? String(ackFor(segs, got)) : "";
    shuffleWrap.toggleAttribute("disabled", !segs.length);

    if (!segs.length) {
      status.className = "status";
      status.textContent = T.reorder.write;
      lightCode("reorder", null);
      return;
    }
    const held = got.size - next;
    if (next === segs.length) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.reorder.allRead(segs.length)}`;
    } else if (held > 0) {
      status.className = "status bad";
      status.innerHTML = `${svg("clock")}${T.reorder.holding(held, segs[next].seq)}`;
    } else {
      status.className = "status";
      status.textContent = got.size ? T.reorder.soFar(segs[next].seq) : T.reorder.tap;
    }
    if (delivered !== null) flash(buffer.querySelector(`[data-i="${delivered}"]`));
    lightCode("reorder", delivered === null ? null : filled ? ["recv", "fill", "ackout"] : ["recv", "ackout"]);
  }

  function deliver(i: number, wrap: HTMLElement) {
    if (got.has(i)) return;
    const before = firstMissing(segs, got);
    got.add(i);
    wrap.toggleAttribute("disabled", true);
    paint(i, firstMissing(segs, got) > before);
  }

  function reset() {
    got = new Set();
    renderArrivals();
    paint();
  }

  input.addEventListener("input", () => {
    segs = split(input.value);
    reset();
  });
  shuffleWrap.addEventListener("action", () => {
    if (segs.length) reset();
  });
  reset();
}
