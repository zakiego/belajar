import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { ORDERS, build, changed, type BuiltStep, type Change } from "./build";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

// A small table: a header row, then one row per item. The first column is a label.
const table = (head: string[], rows: string[][]) =>
  `<div class="ct-table">${[head, ...rows]
    .map((r, i) => `<div class="${i ? "" : "ct-head"}">${r.map((cell) => `<span>${cell}</span>`).join("")}</div>`)
    .join("")}</div>`;

/* ---------- 01 From image to running process ---------- */
{
  const root = byId("flow-run");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const R = T.run;
  const light = (tag: string | null) => lightCode("run", tag);

  // Top to bottom, the way overlayfs stacks them
  const LAYERS: [string, string][] = [
    ["COPY . .", R.appFiles],
    ["RUN npm ci", R.deps],
    ["COPY package*.json ./", "package.json, package-lock.json"],
    ["FROM node:24-slim", R.osFiles],
  ];
  const stack = (rw: boolean, fresh = false) =>
    `${label(R.imageLayers)}<div class="ct-stack">${
      rw ? `<div class="ct-layer rw${fresh ? " reveal" : ""}">${svg("file-text")}<span class="ct-ins">${R.writable}</span><span class="ct-what">${R.thisContainer}</span></div>` : ""
    }${LAYERS.map(([ins, what]) => `<div class="ct-layer">${svg("lock")}<span class="ct-ins">${ins}</span><span class="ct-what">${esc(what)}</span></div>`).join("")}</div>`;

  const steps: Step[] = [
    {
      caption: R.layers,
      button: R.dockerRun,
      enter() {
        light(null);
        flow.active("image");
        panel.innerHTML = stack(false);
      },
    },
    {
      pending: R.mounting,
      caption: R.mounted,
      button: R.setLimits,
      async enter(ctx) {
        light("fs");
        flow.active("image");
        panel.innerHTML = stack(false);
        await flow.move(ctx, "image", "runtime", "shop:1.4");
        flow.active("runtime");
        panel.innerHTML = stack(true, true);
      },
    },
    {
      pending: R.limiting,
      caption: R.limited,
      button: R.namespaces,
      async enter(ctx) {
        light("cg");
        flow.active("runtime");
        panel.innerHTML = "";
        await flow.move(ctx, "runtime", "kernel", "memory.max, cpu.max", "token");
        flow.active("kernel");
        panel.innerHTML = `<div class="reveal">${label(R.cgroup, " <b>/sys/fs/cgroup/shop</b>")}<div class="compare" style="margin-top:0">
          <div><span class="lab">memory.max</span><span class="val">268435456 <span class="ct-muted">= 256 MB</span></span></div>
          <div><span class="lab">cpu.max</span><span class="val">50000 100000 <span class="ct-muted">= ${R.halfCpu}</span></span></div>
        </div></div>`;
      },
    },
    {
      pending: R.isolating,
      caption: R.isolated,
      button: R.start,
      async enter(ctx) {
        light("ns");
        flow.active("runtime");
        panel.innerHTML = "";
        await flow.move(ctx, "runtime", "kernel", "unshare(PID, UTS, NET, MNT)", "token");
        flow.active("kernel");
        panel.innerHTML = `<div class="reveal">${table(
          ["", R.inside, R.host],
          [
            [R.pid, "1", "48213"],
            [R.hostname, "3f9a2c1b7e04", "build-01"],
            [R.network, "eth0 172.17.0.2", "eth0 10.0.0.5"],
            [R.root, R.imageFs, R.hostFs],
          ],
        )}</div>`;
      },
    },
    {
      pending: R.starting,
      caption: R.started,
      button: R.vsVm,
      async enter(ctx) {
        light("start");
        flow.active("kernel");
        panel.innerHTML = "";
        await flow.move(ctx, "kernel", "container", "node /app/server.js", "ok");
        flow.active(["kernel", "container"]);
        panel.innerHTML = `<div class="reveal">${table(
          ["", R.inside, R.host],
          [
            ["uname -r", "6.8.0-49-generic", "6.8.0-49-generic"],
            [R.pid, "1", "48213"],
          ],
        )}<div class="check-row ok">${svg("cpu")}${R.sameKernel}</div></div>`;
      },
    },
    {
      caption: R.vm,
      button: R.startOver,
      enter() {
        light(null);
        flow.active("kernel");
        panel.innerHTML = `<div class="reveal">${table(
          ["", R.containerCol, R.vmCol],
          [
            [R.kernelRow, R.shared, R.ownKernel],
            [R.bootRow, R.likeProcess, R.bootsOs],
            [R.imageRow, R.appOnly, R.fullDisk],
            [R.walls, R.nsCg, R.hypervisor],
          ],
        )}</div><p class="ct-hint">${R.onMac}</p>`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Rebuild after a change ---------- */
{
  const listEl = byId("ct-steps");
  const totalEl = byId("ct-total");
  const status = byId("ct-status");
  const B = T.build;
  let change: Change = "none";
  let order: keyof typeof ORDERS = "deps";
  let before = new Map<string, boolean>();

  const rowHtml = (s: BuiltStep) =>
    `<div class="ct-step ${s.cached ? "hit" : "miss"}" data-text="${esc(s.text)}"><span class="ct-ins">${esc(s.text)}</span><span class="ct-key">${s.key}</span><span class="ct-state">${
      s.cached ? B.cached : B.rebuilt
    }</span><span class="ct-time">${B.sec(s.cached ? 0 : s.secs)}</span></div>`;

  function paint() {
    const r = build(ORDERS[order], changed(change));
    listEl.innerHTML = r.steps.map(rowHtml).join("");
    totalEl.textContent = B.sec(r.secs);
    // flash only the rows whose result changed since the last paint
    r.steps.forEach((s) => {
      if (before.has(s.text) && before.get(s.text) !== s.cached) flash(listEl.querySelector(`[data-text="${CSS.escape(s.text)}"]`));
    });
    before = new Map(r.steps.map((s) => [s.text, s.cached]));

    const misses = r.steps.filter((s) => !s.cached);
    const npm = misses.some((s) => s.text === "RUN npm ci");
    status.className = `status ${npm ? "bad" : "ok"}`;
    status.innerHTML = !misses.length
      ? `${svg("check")}${B.allCached}`
      : npm
        ? `${svg("timer")}${B.slow(B.sec(r.secs))}`
        : `${svg("zap")}${B.fast(B.sec(r.secs))}`;

    lightCode("dockerfile", order === "deps" ? r.steps.map((s, i) => (s.cached ? "" : `l${i}`)).filter(Boolean) : null);
    lightCode("cache", ["key", "copy", ...(misses.length ? ["miss"] : []), ...(misses.length < r.steps.length ? ["hit"] : [])]);
  }

  byId("ct-change").addEventListener("valuechange", (e) => {
    change = ((e as CustomEvent<{ value: string | null }>).detail.value ?? change) as Change;
    paint();
  });
  byId("ct-order").addEventListener("valuechange", (e) => {
    order = ((e as CustomEvent<{ value: string | null }>).detail.value ?? order) as keyof typeof ORDERS;
    before = new Map();
    paint();
  });
  paint();
  lightCode("dockerfile", null);
  lightCode("cache", null);
}

/* ---------- 03 Hit the memory limit ---------- */
{
  const MAX = 512;
  const BASE = 40;
  const STEP = 64;
  const bar = byId("ct-bar");
  const usedEl = byId("ct-used");
  const limitNow = byId("ct-limit-now");
  const status = byId("ct-mem-status");
  const log = byId("ct-log");
  const allocWrap = byId("ct-alloc");
  const M = T.mem;
  let limit = 256;
  let usage = BASE;
  let alive = true;

  function paint() {
    limitNow.innerHTML = `${limit} <small>MB</small>`;
    usedEl.textContent = alive ? `${usage} / ${limit} MB` : `0 / ${limit} MB`;
    bar.style.setProperty("--used", String((alive ? usage : 0) / MAX));
    bar.style.setProperty("--limit", String(limit / MAX));
    bar.toggleAttribute("data-dead", !alive);
    status.className = `status ${alive ? "ok" : "bad"}`;
    status.innerHTML = alive ? `${svg("check")}${M.running}` : `${svg("x")}${M.killed}`;
    allocWrap.toggleAttribute("disabled", !alive);
  }
  function note(text: string, bad = false) {
    log.insertAdjacentHTML("afterbegin", `<li class="reveal${bad ? " bad" : ""}">${text}</li>`);
    while (log.children.length > 6) log.lastElementChild!.remove();
  }
  function kill(need: number) {
    alive = false;
    note(M.oom(need), true);
    note(M.exit, true);
    lightCode("kernel", ["over", "kill"]);
  }

  allocWrap.addEventListener("action", () => {
    if (!alive) return;
    lightCode("server", "alloc");
    const need = usage + STEP;
    if (need > limit) kill(need);
    else {
      usage = need;
      note(M.allocated(usage));
      lightCode("kernel", "fits");
    }
    paint();
  });
  byId("ct-restart").addEventListener("action", () => {
    alive = true;
    usage = BASE;
    note(M.restarted);
    lightCode("server", null);
    lightCode("kernel", null);
    paint();
  });
  byId("ct-limit").addEventListener("valuechange", (e) => {
    limit = Number((e as CustomEvent<{ value: number }>).detail.value);
    // A limit below what is already in use: reclaim can't free heap memory, so the OOM killer runs
    if (alive && usage > limit) {
      note(M.lowered(limit));
      kill(usage);
    }
    paint();
  });
  note(M.boot);
  paint();
}
