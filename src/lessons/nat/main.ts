import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { flash, label } from "../../kit/util";
import { FORWARD, PUBLIC_IP, RANGES, SERVER, STRANGER, classify, inbound, newNat, open, parseIp, type Device, type Mapping } from "./nat";
import { copy } from "./copy";

const T = pick(copy);
const W = T.walk;
const byId = (id: string) => document.getElementById(id)!;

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

/* ---------- 01 Out and back through the router ---------- */
{
  const root = byId("flow-nat");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const LAPTOP = "192.168.1.20:51000";
  const PUB = `${PUBLIC_IP}:40000`;
  const light = (tag: string | string[] | null) => lightCode("router", tag);

  // A packet's two addresses. `hl` marks the one the router just rewrote.
  const packet = (src: string, dst: string, hl: "src" | "dst" | null = null) => `${label(W.packet)}<div class="compare" style="margin-top:0">
      <div><span class="lab">src</span><span class="val ${hl === "src" ? "nat-hl" : ""}" data-src>${src}</span></div>
      <div><span class="lab">dst</span><span class="val ${hl === "dst" ? "nat-hl" : ""}" data-dst>${dst}</span></div>
    </div>`;
  const table = (row: boolean, cls = "") =>
    `<div style="margin-top:20px">${label(W.natTable)}<div class="nat-table">${
      row
        ? `<div class="nat-row ${cls}"><span>${LAPTOP}</span><span class="p">:40000</span><span class="r">${SERVER}</span></div>`
        : `<div class="nat-empty">${W.empty}</div>`
    }</div></div>`;
  const rewrite = (field: "src" | "dst", value: string) => {
    const el = panel.querySelector<HTMLElement>(`[data-${field}]`)!;
    el.textContent = value;
    el.classList.add("nat-hl");
    flash(el);
  };

  const steps: Step[] = [
    {
      caption: W.private,
      button: W.send,
      enter() {
        light(null);
        flow.active("laptop");
        panel.innerHTML = packet(LAPTOP, SERVER) + table(false);
      },
    },
    {
      pending: W.sending,
      caption: W.rewrite,
      button: W.forward,
      async enter(ctx) {
        light(null);
        flow.active("laptop");
        panel.innerHTML = packet(LAPTOP, SERVER) + table(false);
        await flow.move(ctx, "laptop", "router", `src ${LAPTOP}`);
        flow.active("router");
        light("out");
        rewrite("src", PUB);
        await ctx.wait(500);
        panel.lastElementChild!.outerHTML = table(true, "reveal");
      },
    },
    {
      pending: W.forwarding,
      caption: W.serverSees,
      button: W.reply,
      async enter(ctx) {
        light("send");
        flow.active("router");
        panel.innerHTML = packet(PUB, SERVER) + table(true);
        await flow.move(ctx, "router", "server", `src ${PUB}`);
        flow.active("server");
      },
    },
    {
      pending: W.replying,
      caption: W.lookup,
      button: W.deliver,
      async enter(ctx) {
        light(null);
        flow.active("server");
        panel.innerHTML = packet(SERVER, PUB) + table(true);
        await flow.move(ctx, "server", "router", `dst ${PUB}`, "token");
        flow.active("router");
        light("in");
        panel.lastElementChild!.outerHTML = table(true, "hit");
        await ctx.wait(500);
        rewrite("dst", LAPTOP);
      },
    },
    {
      pending: W.delivering,
      caption: W.delivered,
      button: W.tryInbound,
      async enter(ctx) {
        light("in");
        flow.active("router");
        panel.innerHTML = packet(SERVER, LAPTOP, "dst") + table(true);
        await flow.move(ctx, "router", "laptop", `dst ${LAPTOP}`, "ok");
        flow.active("laptop");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}<span>${W.found}</span></div>`);
      },
    },
    {
      pending: W.knocking,
      caption: W.dropped,
      button: W.startOver,
      async enter(ctx) {
        light("drop");
        flow.active("server");
        panel.innerHTML = packet(STRANGER, `${PUBLIC_IP}:8080`) + table(true);
        await dropMove(ctx, root, "server", "router", `dst :8080`);
        flow.active("router");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}<span>${W.noRow}</span></div>`);
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Fill the translation table ---------- */
{
  const tableEl = byId("nat-table");
  const portInput = byId("knock-port") as HTMLInputElement;
  const fromPicker = byId("knock-from");
  const forwardSwitch = byId("knock-forward");
  const clearWrap = byId("open-clear");
  const status = byId("knock-status");
  const X = T.table;
  let nat = newNat();
  let from = SERVER;
  let forward = false;
  let lastKey = "";

  const rowHtml = (m: Mapping, hit: string) =>
    `<div class="nat-row ${hit}" data-port="${m.publicPort}"><span>${m.inside}</span><span class="p">:${m.publicPort}</span><span class="r">${m.remote ?? X.fromForward}</span></div>`;

  function paint(added: number | null = null) {
    const text = portInput.value.trim();
    const port = /^\d+$/.test(text) ? Number(text) : NaN;
    const valid = port >= 1 && port <= 65535;
    const res = valid ? inbound(nat, port, from, forward) : null;
    const rows = forward ? [...nat.table, FORWARD] : nat.table;
    const hitPort = res && res.kind !== "noMapping" ? res.m.publicPort : null;
    const sharedPort = new Set(nat.table.filter((m) => m.device === "laptop").map((m) => m.inside.split(":")[1]));
    const clash = nat.table.some((m) => m.device === "phone" && sharedPort.has(m.inside.split(":")[1]));

    tableEl.innerHTML =
      `<div class="nat-row nat-head"><span>${T.page.inside}</span><span class="p">${T.page.outside}</span><span class="r">${T.page.remote}</span></div>` +
      (rows.length
        ? rows.map((m) => rowHtml(m, m.publicPort === hitPort ? (res!.kind === "forwarded" ? "hit" : "miss") : "")).join("")
        : `<div class="nat-empty">${W.empty}</div>`) +
      (clash ? `<div class="check-row ok">${svg("check")}<span>${X.same}</span></div>` : "");
    if (added !== null) flash(tableEl.querySelector(`[data-port="${added}"]`));
    clearWrap.toggleAttribute("disabled", !nat.table.length);

    let key = "";
    if (!text) {
      status.className = "status";
      status.textContent = X.knockHint;
    } else if (!res) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${X.badPort}`;
    } else if (res.kind === "forwarded") {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${X.forwarded(res.m.inside)}`;
      key = res.m === FORWARD ? "fwd" : "pass";
    } else if (res.kind === "noMapping") {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${X.noMapping(port)}`;
      key = "none";
    } else {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${X.wrongSender(res.m.inside)}`;
      key = "sender";
    }
    if (key !== lastKey) {
      const tags: Record<string, string[]> = { "": [], none: ["lookup", "none"], sender: ["lookup", "sender"], pass: ["lookup", "pass"], fwd: ["lookup", "pass", "forward"] };
      lightCode("filter", tags[key]);
      lastKey = key;
    }
  }

  (["laptop", "phone"] as Device[]).forEach((d) =>
    byId(`open-${d}`).addEventListener("action", () => {
      if (nat.table.length >= 6) return;
      const m = open(nat, d);
      paint(m.publicPort);
    }),
  );
  clearWrap.addEventListener("action", () => {
    nat = newNat();
    paint();
  });
  portInput.addEventListener("input", () => paint());
  fromPicker.addEventListener("valuechange", (e) => {
    from = (e as CustomEvent<{ value: string | null }>).detail.value === "stranger" ? STRANGER : SERVER;
    paint();
  });
  forwardSwitch.addEventListener("checkedchange", (e) => {
    forward = !!(e as CustomEvent<{ value: boolean }>).detail.value;
    paint(forward ? FORWARD.publicPort : null);
  });
  paint();
}

/* ---------- 03 Is this address private? ---------- */
{
  const input = byId("range-input") as HTMLInputElement;
  const list = byId("range-list");
  const status = byId("range-status");
  const R = T.ranges;
  let last = "";

  function paint() {
    const text = input.value.trim();
    const ip = parseIp(text);
    const hit = ip === null ? null : classify(ip);
    list.innerHTML = RANGES.map((r) => `<div class="nat-range ${hit === r ? "hit" : ""} k-${r.kind}"><span>${r.prefix}</span><span class="k">${R.labels[r.kind]}</span></div>`).join("");

    const partial = /^[\d.]*$/.test(text) && text.split(".").length < 4;
    if (!text || (ip === null && partial)) {
      status.className = "status";
      status.textContent = R.type;
    } else if (ip === null) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${R.invalid}`;
    } else if (!hit) {
      status.className = "status ok";
      status.innerHTML = `${svg("globe")}${R.public}`;
    } else {
      const behindNat = hit.kind === "private" || hit.kind === "cgnat";
      status.className = behindNat ? "status" : "status ok";
      status.innerHTML = `${svg(behindNat ? "lock" : "check")}${R.kinds[hit.kind]}`;
    }
    const key = ip === null ? "" : hit ? hit.kind : "public";
    if (key !== last) {
      lightCode("ranges", key ? [key, "check"] : null);
      if (hit) flash(list.querySelector(".nat-range.hit"));
      last = key;
    }
  }

  input.addEventListener("input", paint);
  paint();
}
