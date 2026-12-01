import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { BUF_MB, TABLES, access, hex, offsetOf, parseHex, perms, physical, touched, vpnOf, type Access, type Pid, type Pte } from "./vm";
import { copy } from "./copy";

const T = pick(copy);
const W = T.walk;
const S = T.same;

const byId = (id: string) => document.getElementById(id)!;
const segValue = (e: Event) => (e as CustomEvent<{ value: string | null }>).detail.value;

const row = (kind: "ok" | "bad" | "", icon: IconName, text: string, d = 0) =>
  `<div class="check-row ${kind} reveal" style="--d:${d}ms">${svg(icon)}${text}</div>`;

// A page table as rows. `lit` is the page number to mark.
function tableHtml(rows: Pte[], lit: number | null) {
  const head = `<div class="vm-row vm-head"><span>${T.page.page}</span><span>${T.page.frame}</span><span>${T.page.perms}</span><span>${T.page.segment}</span></div>`;
  return (
    head +
    rows
      .map((p) => {
        const frame = p.frame === null ? `<span class="vm-disk">${S.notPresent}</span>` : hex(p.frame, 3);
        return `<div class="vm-row${p.vpn === lit ? " lit" : ""}"><span>${hex(p.vpn)}</span><span>${frame}</span><span>${perms(p)}</span><span class="vm-muted">${p.seg}</span></div>`;
      })
      .join("")
  );
}

/* ---------- 01 Translate one address ---------- */
{
  const root = byId("flow-walk");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const VA = 0x00403a7c;
  const NEXT = 0x00403a80;
  const pte = TABLES.a.find((p) => p.vpn === vpnOf(VA))!;
  const frame = pte.frame!;
  const light = (tag: string | null) => lightCode("translate", tag);
  const dim = (name: string | null) => ["cpu", "tlb", "table", "ram"].forEach((n) => flow.node(n).toggleAttribute("data-dim", n === name));

  // 0x00403A7C with the page number and the offset in two colors
  const addrHtml = (va: number) => {
    const s = hex(va, 8);
    return `<span class="vm-vpn">${s.slice(0, 7)}</span><span class="vm-off">${s.slice(7)}</span>`;
  };
  const bitsHtml = (va: number) => {
    const b = va.toString(2).padStart(32, "0").replace(/(\d{4})(?=\d)/g, "$1 ");
    // 20 page bits plus 4 spaces between their nibbles, then the 12 offset bits
    return `<span class="vm-vpn">${b.slice(0, 24)}</span> <span class="vm-off">${b.slice(25)}</span>`;
  };
  const splitHtml = (va: number) => `<div class="compare reveal" style="margin-top:0">
      <div><span class="lab">${W.pageNumber}</span><span class="val vm-vpn">${hex(vpnOf(va))}</span></div>
      <div><span class="lab">${W.offset}</span><span class="val vm-off">${hex(offsetOf(va), 3)}</span></div>
    </div>`;
  const tlbHtml = (withNew: boolean, lit: number | null) => {
    const entries = [0x400, 0x7ffff].map((v) => TABLES.a.find((p) => p.vpn === v)!);
    if (withNew) entries.push(pte);
    return `<div class="vm-tlb">${entries
      .map((p) => `<span class="vm-pair${p.vpn === lit ? " lit" : ""}">${hex(p.vpn)} → ${hex(p.frame!, 3)}</span>`)
      .join("")}</div>`;
  };

  const steps: Step[] = [
    {
      caption: W.reads,
      button: W.split,
      enter() {
        light(null);
        dim(null);
        flow.active("cpu");
        panel.innerHTML = `${label(W.virtualAddress)}<p class="vm-big">${hex(VA, 8)}</p>`;
      },
    },
    {
      pending: W.splitting,
      caption: W.splitCaption,
      button: W.askTlb,
      async enter(ctx) {
        light("split");
        dim(null);
        flow.active("cpu");
        panel.innerHTML = `${label(W.virtualAddress)}<p class="vm-big">${addrHtml(VA)}</p>`;
        await ctx.wait(500);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(W.bitsOf)}<p class="vm-bits">${bitsHtml(VA)}</p></div>`);
        await ctx.wait(700);
        panel.insertAdjacentHTML("beforeend", `<div style="margin-top:16px">${splitHtml(VA)}</div>`);
        await ctx.wait(500);
      },
    },
    {
      pending: W.asking,
      caption: W.tlbCaption,
      button: W.walkTable,
      async enter(ctx) {
        light("tlb");
        dim(null);
        flow.active("cpu");
        panel.innerHTML = `${label(W.tlbHolds)}${tlbHtml(false, null)}`;
        await flow.move(ctx, "cpu", "tlb", `${T.page.page} 0x403`);
        flow.active("tlb");
        panel.insertAdjacentHTML("beforeend", row("bad", "x", W.miss));
      },
    },
    {
      pending: W.walking,
      caption: W.walkCaption,
      button: W.build,
      async enter(ctx) {
        light("walk");
        dim(null);
        flow.active("tlb");
        panel.innerHTML = `${label(W.tableRow)}<div class="vm-table">${tableHtml(TABLES.a, null)}</div>`;
        await flow.move(ctx, "tlb", "table", `${T.page.page} 0x403`);
        flow.active("table");
        panel.innerHTML = `${label(W.tableRow)}<div class="vm-table">${tableHtml(TABLES.a, pte.vpn)}</div>
          <div class="compare reveal" style="margin-top:16px">
            <div><span class="lab">${W.present}</span><span class="val vm-ok">${W.inRam}</span></div>
            <div><span class="lab">${T.page.frame}</span><span class="val">${hex(frame, 3)}</span></div>
            <div><span class="lab">${T.page.perms}</span><span class="val">${perms(pte)}</span></div>
          </div>
          ${row("", "layers", W.levels, 400)}`;
        await ctx.wait(900);
      },
    },
    {
      pending: W.building,
      caption: W.buildCaption,
      button: W.readNext,
      async enter(ctx) {
        light("phys");
        dim(null);
        flow.active("table");
        const pa = physical(frame, offsetOf(VA));
        const p = pipe([
          { k: T.page.frame, v: hex(frame, 3) },
          { op: esc(`<< 12 | ${hex(offsetOf(VA), 3)}`), icon: "cpu", dur: 1000, color: "var(--green)" },
          { k: W.physical, v: hex(pa, 6), cls: "vm-ok" },
        ]);
        panel.innerHTML = `${label(W.virtualAddress, ` <b>${hex(VA, 8)}</b>`)}${p.html}`;
        await ctx.wait(p.end);
        await flow.move(ctx, "table", "ram", hex(pa, 6), "token");
        flow.active("ram");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(W.tlbHolds)}${tlbHtml(true, pte.vpn)}</div>`);
        await flow.move(ctx, "ram", "cpu", W.oneByte, "ok");
        flow.active("cpu");
        panel.insertAdjacentHTML("beforeend", row("ok", "check", W.tlbStores));
      },
    },
    {
      pending: W.readingNext,
      caption: W.hitCaption,
      button: W.startOver,
      async enter(ctx) {
        light("hit");
        dim("table");
        flow.active("cpu");
        const pa = physical(frame, offsetOf(NEXT));
        panel.innerHTML = `${label(W.virtualAddress)}<p class="vm-big">${addrHtml(NEXT)}</p><div style="margin-top:16px">${splitHtml(NEXT)}</div>`;
        await flow.move(ctx, "cpu", "tlb", `${T.page.page} 0x403`);
        flow.active("tlb");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(W.tlbHolds)}${tlbHtml(true, pte.vpn)}</div>${row("ok", "zap", W.hit)}`);
        await flow.move(ctx, "tlb", "ram", hex(pa, 6), "token");
        flow.active("ram");
        await flow.move(ctx, "ram", "cpu", W.oneByte, "ok");
        flow.active("cpu");
        panel.insertAdjacentHTML("beforeend", row("ok", "check", W.noWalk));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Same address, different process ---------- */
{
  const input = byId("vm-addr") as HTMLInputElement;
  const procEl = byId("vm-proc");
  const rwEl = byId("vm-rw");
  const vpnEl = byId("vm-vpn");
  const offEl = byId("vm-off");
  const tableName = byId("vm-table-name");
  const rowsEl = byId("vm-rows");
  const status = byId("vm-status");
  const why = byId("vm-why");
  let pid: Pid = "a";
  let write = false;
  let last = "";

  const TAG: Record<Access["kind"], string> = { ok: "ok", unmapped: "unmapped", "not-present": "notpresent", protection: "prot" };

  // How the other process maps the same page, for the "same address" line
  function otherMapping(vpn: number) {
    const other = TABLES[pid === "a" ? "b" : "a"].find((p) => p.vpn === vpn);
    if (!other) return S.otherMissing;
    if (other.frame === null) return S.otherOnDisk;
    return S.elsewhere(hex(other.frame, 3));
  }

  function setStatus(cls: string, icon: IconName | null, text: string) {
    status.className = `status ${cls}`;
    status.innerHTML = (icon ? svg(icon) : "") + esc(text);
  }

  function paint() {
    const raw = input.value;
    const va = parseHex(raw);
    tableName.textContent = T.page.tableOf(pid.toUpperCase());

    if (va === null) {
      vpnEl.textContent = "";
      offEl.textContent = "";
      rowsEl.innerHTML = tableHtml(TABLES[pid], null);
      if (raw.trim()) setStatus("bad", "warning", S.bad);
      else setStatus("vm-idle", null, S.empty);
      why.textContent = "";
      if (last !== "none") {
        lightCode("mmu", null);
        lightCode("fault", null);
        last = "none";
      }
      return;
    }

    const vpn = vpnOf(va);
    vpnEl.textContent = hex(vpn);
    offEl.textContent = hex(offsetOf(va), 3);
    const a = access(pid, va, write);
    rowsEl.innerHTML = tableHtml(TABLES[pid], a.kind === "unmapped" ? null : vpn);
    if (a.kind === "unmapped") rowsEl.insertAdjacentHTML("beforeend", `<div class="vm-row vm-none"><span>${hex(vpn)}</span><span>${S.noRow}</span><span></span><span></span></div>`);

    if (a.kind === "ok") {
      setStatus("ok", "check", S.ok(hex(a.pa, 6)));
      why.textContent = S.okWhy(hex(vpn), hex(a.pte.frame!, 3), otherMapping(vpn));
    } else if (a.kind === "not-present") {
      setStatus("vm-warn", "hard-drive", S.notPresentStatus);
      why.textContent = S.notPresentWhy;
    } else if (a.kind === "protection") {
      setStatus("bad", "lock", S.protection);
      why.textContent = S.protectionWhy;
    } else {
      setStatus("bad", "x", S.unmapped);
      why.textContent = S.unmappedWhy(hex(vpn));
    }

    const key = `${a.kind}`;
    if (key !== last) {
      lightCode("mmu", ["lookup", TAG[a.kind]]);
      lightCode("fault", a.kind === "ok" ? null : TAG[a.kind]);
      last = key;
    }
  }

  input.addEventListener("input", () => {
    paint();
    flash(status);
  });
  procEl.addEventListener("valuechange", (e) => {
    pid = (segValue(e) ?? pid) as Pid;
    paint();
    flash(rowsEl);
  });
  rwEl.addEventListener("valuechange", (e) => {
    write = segValue(e) === "write";
    paint();
  });
  paint();
}

/* ---------- 03 malloc is a promise ---------- */
{
  const slider = byId("vm-slider");
  const mbEl = byId("vm-mb");
  const blocks = [...byId("vm-blocks").querySelectorAll("i")];
  const vszEl = byId("vm-vsz");
  const rssEl = byId("vm-rss");
  const faultsEl = byId("vm-faults");
  const status = byId("vm-lazy-status");
  let mb = 0;
  let lastTag = "";

  const kb = (n: number) => `${formatNumber(n)} KB`;

  function paint() {
    const t = touched(mb);
    mbEl.innerHTML = `${mb} <small>${esc(T.page.of(BUF_MB))}</small>`;
    blocks.forEach((b, k) => b.classList.toggle("on", k < mb));
    vszEl.textContent = `${kb(t.vszKb)} (${BUF_MB} MB)`;
    rssEl.textContent = kb(t.rssKb);
    faultsEl.textContent = formatNumber(t.faults);

    if (mb === 0) {
      status.className = "status vm-idle";
      status.innerHTML = svg("clock") + esc(T.lazy.zero);
    } else if (mb < BUF_MB) {
      status.className = "status vm-mid";
      status.innerHTML = svg("memory-stick") + esc(T.lazy.some(mb, formatNumber(t.pages)));
    } else {
      status.className = "status ok";
      status.innerHTML = svg("check") + esc(T.lazy.all);
    }

    const tag = mb === 0 ? "malloc" : "touch";
    if (tag !== lastTag) {
      lightCode("lazy", tag);
      lastTag = tag;
    }
  }

  slider.addEventListener("valuechange", (e) => {
    mb = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
    flash(rssEl);
  });
  paint();
}
