import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import {
  CWD,
  INODES,
  LETTERS,
  NEW_INODE,
  NEW_NAME,
  ROOT,
  SAVE_DISK,
  SAVE_USED,
  allocate,
  blocksOf,
  bytesOf,
  chunks,
  defragment,
  emptyDisk,
  freeBlocks,
  isCompact,
  largestFreeRun,
  linkCount,
  namesOf,
  pathOf,
  pickBlocks,
  resolve,
  runsOf,
  type Disk,
  type Inode,
  type Letter,
} from "./fs";
import { copy } from "./copy";

const T = pick(copy);
const M = T.meta;

const byId = (id: string) => document.getElementById(id)!;
const statusHtml = (el: HTMLElement, kind: "" | "ok" | "bad" | "warn", text: string) => {
  el.className = `status ${kind}`;
  const icon = kind === "ok" ? svg("check") : kind === "bad" ? svg("x") : kind === "warn" ? svg("warning") : "";
  el.innerHTML = icon + text;
};
const bytesText = (n: number) => `${formatNumber(n)} B`;
const blockText = (b: Inode["blocks"]) => (Array.isArray(b) ? b.join(", ") : M.range(b.from, b.from + b.count - 1, b.count));

// A directory as the table it really is: name on the left, inode number on the right.
function tableHtml(rows: [string, number][], lit: string | null, extra = "") {
  const body = rows
    .map(([n, ino]) => `<div class="fs-row${n === lit ? " lit" : ""}"><span class="nm">${esc(n)}</span><span class="no">${ino}</span></div>`)
    .join("");
  return `<div class="fs-table"><div class="fs-row fs-head"><span class="nm">${M.name}</span><span class="no">${M.inode}</span></div>${body}${extra}</div>`;
}

/* ---------- 01 Save a file ---------- */
{
  const root = byId("flow-save");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const S = T.save;
  const DIR = INODES[CWD];
  const state = { text: "" };
  const light = (tag: string | string[] | null) => {
    lightCode("app", tag);
    lightCode("fs", tag);
  };
  const size = () => bytesOf(state.text).length;
  const picked = () => pickBlocks(size());
  const input = () => panel.querySelector("input");

  const inodeHtml = (bytes: number, blocks: number[] | null, cls = "") =>
    `<div class="compare ${cls}" style="margin-top:0">
      <div><span class="lab">${M.inode}</span><span class="val">${NEW_INODE}</span></div>
      <div><span class="lab">${M.type}</span><span class="val">${M.file} · -rw-r--r--</span></div>
      <div><span class="lab">${M.owner}</span><span class="val">ana</span></div>
      <div><span class="lab">${M.links}</span><span class="val">1</span></div>
      <div><span class="lab">${M.size}</span><span class="val${blocks ? " fs-new" : ""}">${bytesText(bytes)}</span></div>
      <div><span class="lab">${M.blocks}</span><span class="val${blocks ? " fs-new" : " fs-muted"}">${blocks ? blocks.join(", ") : M.none}</span></div>
      <div><span class="lab">${M.name}</span><span class="val fs-muted">${M.notStored}</span></div>
    </div>`;

  const diskHtml = (mine: number[], animate: boolean) =>
    `<div class="fs-grid">${Array.from({ length: SAVE_DISK }, (_, b) => {
      const k = mine.indexOf(b);
      const cls = SAVE_USED.includes(b) ? "used" : k >= 0 ? `mine${animate ? " reveal" : ""}` : "";
      return `<span class="fs-cell ${cls}" style="--d:${k * 350}ms">${b}</span>`;
    }).join("")}</div>
    <div class="fs-key"><span><i class="used"></i>${S.otherFiles}</span><span><i class="mine"></i>${S.picked}</span></div>`;

  const chunkHtml = (mine: number[], delay: number) =>
    `<div class="fs-chunks">${chunks(state.text)
      .map(
        (c, k) =>
          `<div class="fs-chunk reveal" style="--d:${delay + k * 350}ms"><span class="bn">${mine[k]}</span><span class="tx">"${esc(c.text)}"</span>${c.slack ? `<span class="sl">${S.unused(c.slack)}</span>` : ""}</div>`,
      )
      .join("")}</div>`;

  let r: Runner;
  const steps: Step[] = [
    {
      caption: S.write,
      button: S.saveIt,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("app");
        panel.innerHTML = `${label(S.newFile, ` <b>/home/ana/${NEW_NAME}</b>`)}
          <ui-field class="field"><ui-field-label>${S.content}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.text)}" placeholder="${S.contentPlaceholder}" maxlength="48" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.text = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: S.opening,
      caption: S.notThere,
      button: S.makeFile,
      async enter(ctx) {
        light("lookup");
        flow.active("app");
        panel.innerHTML = `${label(S.dirOf("/home/ana", CWD))}${tableHtml(DIR.entries!, null)}`;
        await flow.move(ctx, "app", "dir", `open("${NEW_NAME}")`);
        flow.active("dir");
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("x")}${S.noRow}</div>`);
      },
    },
    {
      pending: S.creating,
      caption: S.created,
      button: S.writeData,
      async enter(ctx) {
        light("create");
        flow.active("dir");
        panel.innerHTML = `${label(S.newInode)}${inodeHtml(0, null)}`;
        await flow.move(ctx, "dir", "inode", "alloc_inode()", "token");
        flow.active("inode");
        await ctx.wait(500);
        await flow.move(ctx, "inode", "dir", `${NEW_NAME} → ${NEW_INODE}`, "ok");
        flow.active("dir");
        const row = `<div class="fs-row lit reveal"><span class="nm">${NEW_NAME}</span><span class="no">${NEW_INODE}</span></div>`;
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:20px">${label(S.rowAdded, ` <b>/home/ana</b>`)}${tableHtml(DIR.entries!, null, row)}</div>`);
      },
    },
    {
      pending: S.writing,
      caption: () => S.wrote(size(), picked().length),
      button: S.updateInode,
      async enter(ctx) {
        light("write");
        flow.active("app");
        const mine = picked();
        panel.innerHTML = `${label(S.diskToy)}`;
        await flow.move(ctx, "app", "disk", `write(${size()} B)`, "token");
        flow.active("disk");
        panel.insertAdjacentHTML("beforeend", diskHtml(mine, true) + chunkHtml(mine, 300));
        await ctx.wait(300 + mine.length * 350 + 300);
      },
    },
    {
      pending: S.recording,
      caption: S.recorded,
      button: S.readBack,
      async enter(ctx) {
        light("inode");
        flow.active("disk");
        const mine = picked();
        panel.innerHTML = `${label(S.newInode)}${inodeHtml(0, null)}`;
        await flow.move(ctx, "disk", "inode", mine.join(", "), "token");
        flow.active("inode");
        panel.innerHTML = `${label(S.newInode)}${inodeHtml(size(), mine)}`;
        flash(panel.querySelector(".compare"));
      },
    },
    {
      pending: S.reading,
      caption: S.readCaption,
      button: S.startOver,
      async enter(ctx) {
        light("read");
        flow.active("app");
        const mine = picked();
        const row = (text: string) => `<div class="check-row ok reveal">${svg("check")}${text}</div>`;
        panel.innerHTML = label(S.reading);
        await flow.move(ctx, "app", "dir", NEW_NAME);
        flow.active("dir");
        panel.insertAdjacentHTML("beforeend", row(S.nameToInode));
        await flow.move(ctx, "dir", "inode", String(NEW_INODE));
        flow.active("inode");
        panel.insertAdjacentHTML("beforeend", row(S.inodeToBlocks(mine.join(", "))));
        await flow.move(ctx, "inode", "disk", mine.join(", "));
        flow.active("disk");
        panel.insertAdjacentHTML("beforeend", row(S.blocksToBytes(size())));
        await flow.move(ctx, "disk", "app", `${size()} B`, "ok");
        flow.active("app");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(S.whatYouGet)}<p class="fs-text">"${esc(state.text)}"</p></div>`);
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}

/* ---------- 02 Directories are tables ---------- */
{
  const input = byId("path-input") as HTMLInputElement;
  const startEl = byId("path-start");
  const tablesEl = byId("path-tables");
  const inodeEl = byId("path-inode");
  const status = byId("path-status");
  const P = T.path;
  let last = "";

  const metaHtml = (num: number) => {
    const ino = INODES[num];
    const names = namesOf(num);
    return `<div class="compare" style="margin-top:0">
        <div><span class="lab">${M.inode}</span><span class="val">${num}</span></div>
        <div><span class="lab">${M.type}</span><span class="val">${ino.dir ? M.dir : M.file} · ${ino.mode}</span></div>
        <div><span class="lab">${M.size}</span><span class="val">${bytesText(ino.size)}</span></div>
        <div><span class="lab">${M.owner}</span><span class="val">${ino.owner}</span></div>
        <div><span class="lab">${M.links}</span><span class="val${linkCount(num) > 1 && !ino.dir ? " fs-new" : ""}">${linkCount(num)}</span></div>
        <div><span class="lab">${M.blocks}</span><span class="val">${blockText(ino.blocks)}</span></div>
        <div><span class="lab">${M.name}</span><span class="val fs-muted">${M.notStored}</span></div>
      </div>${!ino.dir && names.length > 1 ? `<div class="check-row ok">${svg("copy")}${P.alsoAt(names.map((n) => `<b class="fs-path">${esc(n)}</b>`).join(P.and))}</div>` : ""}`;
  };

  function paint() {
    const path = input.value.trim();
    if (!path) {
      startEl.textContent = "";
      tablesEl.innerHTML = "";
      inodeEl.innerHTML = "";
      statusHtml(status, "", P.type);
      if (last) lightCode("namei", null);
      last = "";
      return;
    }
    const res = resolve(path);
    startEl.textContent = res.start === ROOT ? P.startRoot : P.startCwd;
    tablesEl.innerHTML = res.hops
      .map((h) => {
        const miss = h.found === null ? `<div class="fs-row miss"><span class="nm">${esc(h.name)}</span><span class="no">${svg("x")}</span></div>` : "";
        return `<div class="fs-hop">${label(P.tableOf(pathOf(h.dir), h.dir))}${tableHtml(INODES[h.dir].entries!, h.found === null ? null : h.name, miss)}</div>`;
      })
      .join("");
    if (res.error?.code === "ENOTDIR") {
      tablesEl.insertAdjacentHTML("beforeend", `<div class="fs-hop"><div class="check-row bad" style="margin-top:0">${svg("x")}${esc(P.notDir(res.error.at))}</div></div>`);
    }

    let tags: string[];
    if (res.inode !== null) {
      inodeEl.innerHTML = metaHtml(res.inode);
      statusHtml(status, "ok", P.found(res.inode, res.hops.length));
      tags = res.hops.length ? ["start", "lookup", "found"] : ["start", "found"];
    } else {
      const err = res.error!;
      inodeEl.innerHTML = `<p class="fs-muted fs-none">${err.code}</p>`;
      statusHtml(status, "bad", esc(err.code === "ENOENT" ? P.enoent(err.at) : P.enotdir(err.at)));
      tags = ["start", "lookup", err.code === "ENOENT" ? "enoent" : "enotdir"];
    }
    const key = tags.join(",");
    if (key !== last) {
      lightCode("namei", tags);
      last = key;
    }
  }

  input.addEventListener("input", paint);
  document.querySelectorAll<HTMLElement>("#paths [data-try]").forEach((b) =>
    b.addEventListener("action", () => {
      input.value = b.dataset.try!;
      paint();
      flash(tablesEl);
    }),
  );
  paint();
}

/* ---------- 03 Fragmentation ---------- */
{
  const slider = byId("frag-slider");
  const sizeEl = byId("frag-size");
  const createWrap = byId("frag-create");
  const defragWrap = byId("frag-defrag");
  const diskEl = byId("frag-disk");
  const freeEl = byId("frag-free");
  const runEl = byId("frag-run");
  const filesEl = byId("frag-files");
  const status = byId("frag-status");
  const F = T.frag;
  let disk: Disk = emptyDisk();
  let size = 4;
  // Blocks that just changed, so only they rise in.
  let fresh = new Set<number>();

  const present = () => LETTERS.filter((f) => disk.includes(f));

  function create() {
    const f = LETTERS.find((x) => !disk.includes(x));
    if (!f) {
      statusHtml(status, "warn", F.full);
      return;
    }
    const a = allocate(disk, size);
    if (a.kind === "nospace") {
      statusHtml(status, "bad", F.noSpace(size, freeBlocks(disk).length));
      lightCode("alloc", ["fit", "nospace"]);
      return;
    }
    a.blocks.forEach((b) => {
      disk[b] = f;
      fresh.add(b);
    });
    if (a.kind === "fit") {
      statusHtml(status, "ok", F.fit(f, size));
      lightCode("alloc", "fit");
    } else {
      statusHtml(status, "warn", F.split(f, runsOf(a.blocks).length));
      lightCode("alloc", ["fit", "split"]);
    }
  }

  function remove(f: Letter) {
    const blocks = blocksOf(disk, f);
    blocks.forEach((b) => (disk[b] = null));
    statusHtml(status, "ok", F.deleted(f, blocks.length));
    lightCode("alloc", "free");
  }

  function defrag() {
    const out = defragment(disk);
    out.disk.forEach((x, i) => x !== disk[i] && fresh.add(i));
    disk = out.disk;
    statusHtml(status, "ok", F.moved(out.moved));
    lightCode("alloc", "defrag");
  }

  function paint() {
    sizeEl.textContent = F.blocks(size);
    diskEl.innerHTML = disk
      .map((x, i) => `<i class="fs-blk${x ? "" : " free"}${fresh.has(i) && x ? " reveal" : ""}"${x ? ` data-f="${x}"` : ""}>${x ?? ""}</i>`)
      .join("");
    fresh = new Set();
    const free = freeBlocks(disk).length;
    freeEl.textContent = F.blocks(free);
    runEl.textContent = F.blocks(largestFreeRun(disk));
    runEl.classList.toggle("fs-warn", free > 0 && largestFreeRun(disk) < free);

    const files = present();
    filesEl.innerHTML = files.length
      ? files
          .map((f) => {
            const blocks = blocksOf(disk, f);
            const pieces = runsOf(blocks).length;
            const piecesHtml = pieces > 1 ? `<span class="fs-warn" title="${F.seeks(pieces)}">${F.pieces(pieces)}</span>` : F.pieces(1);
            return `<div class="fs-file">
              <span class="fs-chip" data-f="${f}">${f}</span>
              <span class="fs-file-name">${F.fileName(f)}<small>${F.blocks(blocks.length)} · ${piecesHtml} · ${runsOf(blocks)
                .map((r) => (r.length > 1 ? `${r[0]}-${r.at(-1)}` : r[0]))
                .join(", ")}</small></span>
              <ui-button data-del="${f}"><button type="button" class="btn btn-secondary btn-icon" aria-label="${F.deleteFile(f)}">${svg("x")}</button></ui-button>
            </div>`;
          })
          .join("")
      : `<p class="fs-muted fs-none">${M.none}</p>`;
    filesEl.querySelectorAll<HTMLElement>("[data-del]").forEach((b) =>
      b.addEventListener("action", () => {
        remove(b.dataset.del as Letter);
        paint();
        createWrap.querySelector("button")?.focus();
      }),
    );
    defragWrap.toggleAttribute("disabled", isCompact(disk));
  }

  slider.addEventListener("valuechange", (e) => {
    size = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  createWrap.addEventListener("action", () => {
    create();
    paint();
  });
  defragWrap.addEventListener("action", () => {
    if (isCompact(disk)) return;
    defrag();
    paint();
  });
  statusHtml(status, "", F.start);
  paint();
}

