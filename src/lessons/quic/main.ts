import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { flash, label } from "../../kit/util";
import { PACKETS, PATHS, RESEND_AT, STREAMS, lookup, serverTable, streamDone, type Net, type StreamId } from "./quic";
import { copy } from "./copy";

const T = pick(copy);
const H = T.handshake;
const byId = (id: string) => document.getElementById(id)!;
const FILES: Record<StreamId, string> = { html: "index.html", css: "app.css", img: "hero.jpg" };
const ok = (text: string) => `<div class="check-row ok reveal">${svg("check")}<span>${text}</span></div>`;

/* ---------- 01 One round trip, then zero ---------- */
{
  const root = byId("flow-quic");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const light = (quic: string | string[] | null, tcp: string | null = null) => {
    lightCode("quic", quic);
    lightCode("tcp", tcp);
  };
  const counter = (n: number) =>
    `<div class="qc-rtt"><span class="qc-rtt-n">${n}</span><span>${H.rtts}</span></div>`;
  const flight = (items: string[]) =>
    `<div style="margin-top:16px">${label(H.flight)}<div class="qc-chips">${items.map((i, k) => `<span class="qc-chip reveal" style="--d:${k * 150}ms">${i}</span>`).join("")}</div></div>`;
  const bars = (highlight: "quic" | "quic0") => {
    const rows: [string, number, string][] = [
      [H.tcp12Row, 3, ""],
      [H.tcpRow, 2, ""],
      [H.quicRow, 1, highlight === "quic" ? "on" : ""],
      [H.quic0Row, 0, highlight === "quic0" ? "on" : ""],
    ];
    return `<div class="qc-bars">${rows
      .map(([name, n, cls]) => `<div class="qc-bar ${cls}"><span class="l">${name}</span><span class="track"><i style="--w:${n / 3}"></i></span><span class="v">${n} RTT</span></div>`)
      .join("")}</div>`;
  };

  const steps: Step[] = [
    {
      caption: H.wants,
      button: H.sendInitial,
      enter() {
        light(null);
        flow.active("client");
        panel.innerHTML = counter(0);
      },
    },
    {
      pending: H.sending,
      caption: H.initial,
      button: H.reply,
      async enter(ctx) {
        light("initial");
        flow.active("client");
        panel.innerHTML = counter(0) + flight(["Initial", "ClientHello", "key share"]);
        await flow.move(ctx, "client", "server", "Initial · ClientHello");
        flow.active("server");
      },
    },
    {
      pending: H.replying,
      caption: H.serverReply,
      button: H.sendRequest,
      async enter(ctx) {
        light("server");
        flow.active("server");
        panel.innerHTML = counter(0) + flight(["ServerHello", "key share", "certificate", "Finished"]);
        await flow.move(ctx, "server", "client", "Handshake · cert, Finished", "token");
        flow.active("client");
        panel.innerHTML = counter(1) + flight(["ServerHello", "key share", "certificate", "Finished"]) + ok(H.keys);
      },
    },
    {
      pending: H.sending,
      caption: H.request,
      button: H.compare,
      async enter(ctx) {
        light("request");
        flow.active("client");
        panel.innerHTML = counter(1) + flight(["Finished", "GET /"]);
        await flow.move(ctx, "client", "server", "1-RTT · GET /", "ok");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", ok(H.sentNow));
      },
    },
    {
      caption: H.tcpCompare,
      button: H.comeBack,
      enter() {
        light(null, "tcp");
        flow.active(null);
        panel.innerHTML = bars("quic");
      },
    },
    {
      pending: H.resuming,
      caption: H.zeroRtt,
      button: H.startOver,
      async enter(ctx) {
        light("zero");
        flow.active("client");
        panel.innerHTML = counter(0) + flight(["Initial", "ClientHello", "ticket", "0-RTT: GET /"]);
        await flow.move(ctx, "client", "server", "Initial + 0-RTT · GET /", "ok");
        flow.active("server");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${bars("quic0")}</div><p class="note reveal">${svg("warning")}${H.replayNote}</p>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Lose one packet ---------- */
{
  const picker = byId("hol-proto");
  const packetsEl = byId("hol-packets");
  const filesEl = byId("hol-files");
  const status = byId("hol-status");
  const O = T.hol;
  const lost = new Set<number>();
  let proto: "tcp" | "quic" = "tcp";

  packetsEl.innerHTML = PACKETS.map(
    (p) => `<ui-button data-i="${p.i}"><button type="button" class="btn btn-secondary qc-pkt qc-${p.stream}" aria-pressed="false"><span class="s">${p.stream}</span>${p.part}/3</button></ui-button>`,
  ).join("");

  function paint() {
    const done = streamDone(proto, lost);
    const quicDone = streamDone("quic", lost);
    const free = streamDone("quic", new Set());
    packetsEl.querySelectorAll<HTMLElement>("ui-button").forEach((w) => {
      const on = lost.has(Number(w.dataset.i));
      w.querySelector("button")!.setAttribute("aria-pressed", String(on));
    });
    filesEl.innerHTML = STREAMS.map((s) => {
      const late = done[s] > free[s];
      const blockedByOther = done[s] > quicDone[s];
      const tag = !late ? O.onTime : blockedByOther ? O.waits : O.lost;
      return `<div class="qc-file ${late ? (blockedByOther ? "blocked" : "late") : ""}"><span class="n">${FILES[s]}</span><span class="track"><i style="--w:${done[s] / (RESEND_AT + 10)}"></i></span><span class="t">${done[s]} ms <small>${tag}</small></span></div>`;
    }).join("");

    if (!lost.size) {
      status.className = "status";
      status.textContent = O.tap;
      lightCode("streams", null);
      return;
    }
    const blocked = STREAMS.filter((s) => done[s] > quicDone[s]).length;
    if (proto === "tcp") {
      status.className = "status bad";
      status.innerHTML = `${svg("clock")}${blocked ? O.tcpBlocked(blocked) : O.tcpOnly}`;
    } else {
      const waiting = STREAMS.filter((s) => done[s] > free[s]).map((s) => FILES[s]);
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${O.quicFine(waiting.join(", "))}`;
    }
    lightCode("streams", proto);
  }

  packetsEl.querySelectorAll<HTMLElement>("ui-button").forEach((w) => {
    w.addEventListener("action", () => {
      const i = Number(w.dataset.i);
      if (lost.has(i)) lost.delete(i);
      else lost.add(i);
      paint();
      flash(filesEl);
    });
  });
  picker.addEventListener("valuechange", (e) => {
    proto = ((e as CustomEvent<{ value: string | null }>).detail.value ?? proto) as "tcp" | "quic";
    paint();
  });
  paint();
}

/* ---------- 03 Walk out of Wi-Fi ---------- */
{
  const protoPicker = byId("mig-proto");
  const netPicker = byId("mig-net");
  const fromEl = byId("mig-from");
  const keyEl = byId("mig-key");
  const tableEl = byId("mig-table");
  const status = byId("mig-status");
  const M = T.migrate;
  let proto: "tcp" | "quic" = "tcp";
  let net: Net = "wifi";

  function paint() {
    const r = lookup(proto, net);
    fromEl.textContent = PATHS[net];
    keyEl.textContent = proto === "tcp" ? r.key : `DCID ${r.key}`;
    tableEl.innerHTML = serverTable(proto)
      .map((row, i) => `<div class="qc-row ${i === r.hit ? "hit" : ""}"><span class="k">${row.key}</span><span class="c">${row.conn}</span></div>`)
      .join("");
    const found = r.hit >= 0;
    const text = proto === "tcp" ? (found ? M.tcpOk : M.tcpLost) : net === "wifi" ? M.quicOk : M.quicMoved;
    status.className = `status ${found ? "ok" : "bad"}`;
    status.innerHTML = `${svg(found ? "check" : "x")}${text}`;
    lightCode("lookup", proto === "tcp" ? (found ? "tcp" : ["tcp", "tcpmiss"]) : net === "wifi" ? "quic" : ["quic", "moved"]);
    flash(keyEl);
  }

  protoPicker.addEventListener("valuechange", (e) => {
    proto = ((e as CustomEvent<{ value: string | null }>).detail.value ?? proto) as "tcp" | "quic";
    paint();
  });
  netPicker.addEventListener("valuechange", (e) => {
    net = ((e as CustomEvent<{ value: string | null }>).detail.value ?? net) as Net;
    paint();
  });
  paint();
}
