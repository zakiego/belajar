import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { SRC_IP, datagram, dnsQuery, hex, outOfOrder, roll, simulate, utf8, type Roll } from "./datagram";
import { copy } from "./copy";

const T = pick(copy);
const A = T.ask;
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string) =>
  `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(icon)}<span>${text}</span></div>`;

// Bytes as hex, each span tagged with the header field it belongs to.
function hexHtml(header: number[], data: number[]) {
  const field = (i: number) => (i < 4 ? "port" : i < 6 ? "len" : "sum");
  const head = header.map((b, i) => `<span class="f-${field(i)}">${hex(b)}</span>`).join("");
  const body = data.map((b) => `<span class="f-data">${hex(b)}</span>`).join("");
  return head + body;
}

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

/* ---------- 01 Ask without a handshake ---------- */
{
  const root = byId("flow-ask");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const query = dnsQuery("shop.test");
  const dg = datagram(53124, 53, query, SRC_IP, "1.1.1.1");
  const chip = `UDP :53 · ${dg.length} B`;
  const light = (client: string | string[] | null, server: string | string[] | null) => {
    lightCode("client", client);
    lightCode("server", server);
  };
  const fields = `${label(A.datagram)}<div class="compare" style="margin-top:0">
      <div><span class="lab">${A.srcPort}</span><span class="val">53124</span></div>
      <div><span class="lab">${A.dstPort}</span><span class="val">53</span></div>
      <div><span class="lab">${A.length}</span><span class="val">${dg.length}</span></div>
      <div><span class="lab">${A.checksum}</span><span class="val">0x${hex(dg.sum, 4)}</span></div>
    </div>`;

  const steps: Step[] = [
    {
      caption: A.wants,
      button: A.sendQuery,
      enter() {
        light(null, null);
        flow.active("laptop");
        panel.innerHTML = `${fields}<div style="margin-top:16px">${label(A.query, ` <b>${query.length} B</b>`)}<div class="udp-bytes">${hexHtml([], query)}</div></div>`;
      },
    },
    {
      pending: A.sending,
      caption: A.goesOut,
      button: A.answer,
      async enter(ctx) {
        light("send", "recv");
        flow.active("laptop");
        panel.innerHTML = `${label(A.datagram, ` <b>${dg.length} B</b>`)}<div class="udp-bytes">${hexHtml(dg.header, dg.data)}</div>`;
        await flow.move(ctx, "laptop", "dns", chip);
        flow.active("dns");
        panel.insertAdjacentHTML("beforeend", row(true, "check", A.noState));
      },
    },
    {
      pending: A.answering,
      caption: A.oneRtt,
      button: A.askAgain,
      async enter(ctx) {
        light("answer", "reply");
        flow.active("dns");
        panel.innerHTML = "";
        await flow.move(ctx, "dns", "laptop", "A 203.0.113.7", "ok");
        flow.active("laptop");
        panel.innerHTML = row(true, "zap", A.udpRtt) + row(false, "clock", A.tcpRtt);
      },
    },
    {
      pending: A.sending,
      caption: A.dropped,
      button: A.wait,
      async enter(ctx) {
        light("send", null);
        flow.active("laptop");
        panel.innerHTML = "";
        await dropMove(ctx, root, "laptop", "net", chip);
        panel.innerHTML = row(false, "x", A.silence);
      },
    },
    {
      pending: A.waiting,
      caption: A.appRetries,
      button: A.startOver,
      async enter(ctx) {
        light(["lost", "retry"], null);
        flow.active("laptop");
        const p = pipe([
          { k: "shop.test", v: A.noReply },
          { op: A.timeout, icon: "timer", dur: 1600, color: "var(--amber)" },
          { k: A.resend, v: chip },
        ]);
        panel.innerHTML = p.html;
        await ctx.wait(p.end + 200);
        light(["retry"], "recv");
        await flow.move(ctx, "laptop", "dns", chip, "token");
        flow.active("dns");
        light("answer", "reply");
        await flow.move(ctx, "dns", "laptop", "A 203.0.113.7", "ok");
        flow.active("laptop");
        panel.insertAdjacentHTML("beforeend", row(true, "check", A.gotIt));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 An 8-byte header ---------- */
{
  const input = byId("dg-input") as HTMLInputElement;
  const fieldsEl = byId("dg-fields");
  const bytesEl = byId("dg-bytes");
  const status = byId("dg-status");
  const DST = "203.0.113.7";
  let had = false;

  function paint() {
    const data = utf8(input.value);
    const dg = datagram(53124, 9000, data, SRC_IP, DST);
    const f = (cls: string, lab: string, val: string) =>
      `<div><span class="lab">${lab}</span><span class="val ${cls}">${val}</span></div>`;
    fieldsEl.innerHTML =
      f("f-port", A.srcPort, "53124") +
      f("f-port", A.dstPort, "9000") +
      f("f-len", A.length, `${dg.length} <span class="udp-muted">= 8 + ${data.length}</span>`) +
      f("f-sum", A.checksum, `0x${hex(dg.sum, 4)}`) +
      f("f-data", "data", data.length ? esc(input.value) : `<span class="udp-muted">0 B</span>`);
    bytesEl.innerHTML = hexHtml(dg.header, dg.data);

    if (!data.length) {
      status.className = "status";
      status.textContent = T.build.type;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.build.fits(data.length, dg.length)}`;
    }
    if (!!data.length !== had) {
      lightCode("header", data.length ? ["ports", "length", "sum", "data"] : null);
      had = !!data.length;
    }
  }

  input.addEventListener("input", () => {
    paint();
    flash(fieldsEl.querySelector(".f-sum"));
  });
  paint();
}

/* ---------- 03 Lose some on the way ---------- */
{
  const protoPicker = byId("race-proto");
  const slider = byId("race-loss");
  const lossNow = byId("race-loss-now");
  const sendWrap = byId("race-send");
  const rowsEl = byId("race-rows");
  const deliveredEl = byId("race-delivered");
  const orderEl = byId("race-order");
  const lastEl = byId("race-last");
  const status = byId("race-status");
  const SCALE = 460;
  let proto: "udp" | "tcp" = "udp";
  let loss = 20;
  let dice: Roll | null = null;

  function paint() {
    lossNow.textContent = `${loss}%`;
    if (!dice) {
      rowsEl.innerHTML = "";
      deliveredEl.textContent = orderEl.textContent = lastEl.textContent = "-";
      status.className = "status";
      status.textContent = T.race.press;
      lightCode("receive", null);
      lightCode("game", null);
      return;
    }
    const fates = simulate(proto, dice);
    const got = fates.filter((f) => f.read !== null).sort((a, b) => a.read! - b.read! || a.n - b.n);
    const lost = fates.filter((f) => f.read === null);
    const ooo = proto === "udp" ? outOfOrder(fates) : 0;
    const last = got.length ? Math.max(...got.map((f) => f.read!)) : 0;

    rowsEl.innerHTML = [...got, ...lost]
      .map((f) => {
        const blocker = f.waited ? fates.find((b) => b.n < f.n && b.arrive === f.read) : null;
        const tag = f.read === null ? T.race.lost : f.lost ? T.race.resent : blocker ? T.race.waited(blocker.n) : "";
        const cls = f.read === null ? "lost" : f.lost || f.waited ? "late" : "";
        const w = f.read === null ? 0 : f.read / SCALE;
        return `<div class="udp-row ${cls}"><span class="n">#${f.n}</span><span class="track"><i style="--w:${w}"></i></span><span class="t">${f.read === null ? "" : `${f.read} ms`} <small>${tag}</small></span></div>`;
      })
      .join("");
    // Grow the bars from zero on the next frame, so the transition runs.
    requestAnimationFrame(() => requestAnimationFrame(() => rowsEl.classList.add("grown")));
    rowsEl.classList.remove("grown");

    deliveredEl.textContent = `${got.length} / ${fates.length}`;
    orderEl.textContent = String(ooo);
    lastEl.textContent = got.length ? `${last} ms` : "-";

    let ok = true;
    let text: string;
    if (proto === "udp") {
      if (lost.length) {
        ok = false;
        text = T.race.udpLost(lost.length);
      } else text = ooo ? T.race.udpOrder : T.race.udpClean;
    } else {
      const slowed = fates.some((f) => f.lost);
      ok = !slowed;
      text = slowed ? T.race.tcpSlow(last) : T.race.tcpClean;
    }
    status.className = `status ${ok ? "ok" : "bad"}`;
    status.innerHTML = `${svg(ok ? "check" : "warning")}${text}`;
    lightCode("receive", proto);
    lightCode("game", proto === "udp" ? (ooo ? ["udp", "late"] : "udp") : null);
  }

  protoPicker.addEventListener("valuechange", (e) => {
    proto = ((e as CustomEvent<{ value: string | null }>).detail.value ?? proto) as "udp" | "tcp";
    paint();
  });
  slider.addEventListener("valuechange", (e) => {
    loss = Number((e as CustomEvent<{ value: number }>).detail.value);
    lossNow.textContent = `${loss}%`;
  });
  sendWrap.addEventListener("action", () => {
    dice = roll(loss);
    paint();
  });
  paint();
}
