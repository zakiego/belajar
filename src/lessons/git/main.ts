import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { BASE_TIME, blob, objectPath, short, snapshot } from "./objects";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${text}</div>`;

// An object as `git cat-file -p` prints it. Lines starting with `hl` light up.
const objectView = (title: string, id: string, lines: string[], hl: string[] = []) =>
  `${label(title, ` <b>${short(id)}</b>`)}<pre class="gt-obj">${lines
    .map((l) => (hl.some((p) => l.startsWith(p)) ? `<span class="hl">${esc(l)}</span>` : esc(l)))
    .join("\n")}</pre>`;

// Ref files and what is inside them.
const refsView = (title: string, refs: [string, string, boolean?][]) =>
  `${label(title)}<div class="compare gt-refs" style="margin-top:0">${refs
    .map(([file, value, hl]) => `<div><span class="lab">${esc(file)}</span><span class="val${hl ? " gt-new" : ""}">${esc(value)}</span></div>`)
    .join("")}</div>`;

/* ---------- 01 What add and commit write ---------- */
{
  const root = byId("flow-git");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const FILES1 = { "README.md": "# Shop\n", "app.js": 'console.log("shop is open");\n' };
  const FILES2 = { ...FILES1, "app.js": 'console.log("open 9 to 5");\n' };
  const s1 = snapshot(FILES1, [], "Add the shop", BASE_TIME);
  const s2 = snapshot(FILES2, [s1.commit.id], "Add opening hours", BASE_TIME + 600);
  const light = (tag: string | null) => {
    lightCode("add", tag);
    lightCode("commit", tag);
  };

  const filesView = (files: Record<string, string>, changed?: string) =>
    `${label(F.workingTree)}<div class="compare" style="margin-top:0">${Object.entries(files)
      .map(([name, text]) => `<div><span class="lab">${name}</span><span class="val${name === changed ? " gt-new" : ""}">${esc(text.trimEnd())}</span></div>`)
      .join("")}</div>`;
  const indexView = (blobs: { name: string; id: string }[], marks?: Record<string, string>) =>
    `${label(F.indexLabel)}<div class="compare" style="margin-top:0">${blobs
      .map((b) => {
        const mark = marks?.[b.name];
        const fresh = mark === F.newBlob;
        return `<div><span class="lab">${b.name}</span><span class="val"><span class="${fresh ? "gt-new" : ""}">${short(b.id)}</span>${mark ? ` <span class="gt-muted">${mark}</span>` : ""}</span></div>`;
      })
      .join("")}</div>`;

  const steps: Step[] = [
    {
      caption: F.twoFiles,
      button: F.gitAdd,
      enter() {
        light(null);
        flow.active("work");
        panel.innerHTML = filesView(FILES1);
      },
    },
    {
      pending: F.hashing,
      caption: F.blobs,
      button: F.gitCommit,
      async enter(ctx) {
        light("add");
        flow.active("work");
        const pipes = s1.blobs.map((b) =>
          pipe([
            { k: b.name, v: esc(FILES1[b.name as keyof typeof FILES1].trimEnd()) },
            { op: "SHA-1", icon: "hash", dur: 700, color: "var(--amber)" },
            { k: "blob", v: short(b.id) },
          ]),
        );
        panel.innerHTML = pipes.map((p) => p.html).join("");
        await ctx.wait(pipes[0].end);
        await flow.move(ctx, "work", "objects", F.blobsChip(2), "token");
        flow.active(["index", "objects"]);
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${indexView(s1.blobs)}</div>`);
      },
    },
    {
      pending: F.writingTree,
      caption: F.tree,
      button: F.next,
      async enter(ctx) {
        light("tree");
        flow.active("index");
        panel.innerHTML = indexView(s1.blobs);
        await flow.move(ctx, "index", "objects", `tree ${short(s1.tree.id)}`, "token");
        flow.active("objects");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${objectView(F.treeObject, s1.tree.id, s1.tree.lines)}</div>`);
      },
    },
    {
      caption: F.commit,
      button: F.moveBranch,
      async enter(ctx) {
        light("commit");
        flow.active("objects");
        panel.innerHTML = `<div class="reveal">${objectView(F.commitObject, s1.commit.id, s1.commit.lines, ["tree"])}</div>`;
        await ctx.wait(400);
      },
    },
    {
      pending: F.movingBranch,
      caption: F.ref,
      button: F.editAndCommit,
      async enter(ctx) {
        light("ref");
        flow.active("objects");
        panel.innerHTML = objectView(F.commitObject, s1.commit.id, s1.commit.lines);
        await flow.move(ctx, "objects", "refs", short(s1.commit.id), "ok");
        flow.active("refs");
        panel.innerHTML = `<div class="reveal">${refsView(F.refsLabel, [
          [".git/refs/heads/main", s1.commit.id, true],
          [".git/HEAD", "ref: refs/heads/main"],
        ])}</div>`;
      },
    },
    {
      pending: F.committing,
      caption: F.second,
      button: F.startOver,
      async enter(ctx) {
        light("second");
        flow.active("work");
        panel.innerHTML = filesView(FILES2, "app.js");
        await flow.move(ctx, "work", "objects", "app.js", "token");
        flow.active(["index", "objects"]);
        const marks = { "README.md": F.reused, "app.js": F.newBlob };
        panel.innerHTML = `${indexView(s2.blobs, marks)}<div class="reveal" style="margin-top:16px">${objectView(F.commitObject, s2.commit.id, s2.commit.lines, ["tree", "parent"])}</div>`;
        await flow.move(ctx, "objects", "refs", short(s2.commit.id), "ok");
        flow.active("refs");
        panel.insertAdjacentHTML("beforeend", row(true, F.newObjects));
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Hash a file yourself ---------- */
{
  const input = byId("gt-input") as HTMLInputElement;
  const bytesEl = byId("gt-bytes");
  const idEl = byId("gt-id");
  const pathEl = byId("gt-path");
  const status = byId("gt-status");
  const storeEl = byId("gt-store");
  const countEl = byId("gt-count");
  const B = T.blob;
  const store = new Map<string, string>();
  let newline = false;

  const content = () => input.value + (newline ? "\n" : "");
  const shown = (text: string) => esc(text).replace(/\n/g, '<span class="gt-nl">\\n</span>');

  function paint() {
    const text = content();
    const o = blob(text);
    bytesEl.innerHTML = `${esc(o.header)}<span class="gt-nl">\\0</span>${shown(text)}`;
    idEl.textContent = o.id;
    pathEl.textContent = objectPath(o.id);
    status.className = "status";
    status.innerHTML = text === "" ? `${svg("file-text")}${B.empty}` : "";
    lightCode("hash", ["header", "id", "path"]);
  }

  function paintStore(fresh?: string) {
    countEl.textContent = B.objects(store.size);
    storeEl.innerHTML = store.size
      ? [...store]
          .map(
            ([id, text]) =>
              `<div data-id="${id}"${id === fresh ? ' class="reveal"' : ""}><span class="gt-oid">${short(id)}</span><span class="gt-muted">blob</span><span class="gt-oc">${text ? shown(text) : `<span class="gt-muted">${B.emptyFile}</span>`}</span></div>`,
          )
          .join("")
      : `<p class="gt-empty">${B.nothing}</p>`;
  }

  input.addEventListener("input", paint);
  byId("gt-newline").addEventListener("checkedchange", (e) => {
    newline = !!(e as CustomEvent<{ value: boolean }>).detail.value;
    paint();
    flash(idEl);
  });
  byId("gt-add").addEventListener("action", () => {
    const text = content();
    const { id } = blob(text);
    if (store.has(id)) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${B.exists}`;
      flash(storeEl.querySelector(`[data-id="${id}"]`));
      lightCode("hash", ["id", "path", "exists"]);
      return;
    }
    store.set(id, text);
    paintStore(id);
    status.className = "status ok";
    status.innerHTML = `${svg("archive")}${B.written(`.git/objects/${id.slice(0, 2)}/${id.slice(2, 8)}…`)}`;
    lightCode("hash", ["header", "id", "path", "write"]);
  });
  paint();
  paintStore();
  lightCode("hash", null);
}

/* ---------- 03 Branch and merge ---------- */
{
  const root = byId("flow-branch");
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const graph = byId("gt-graph");
  const edgesEl = graph.querySelector<SVGGElement>("[data-edges]")!;
  const commitsEl = graph.querySelector<SVGGElement>("[data-commits]")!;
  const chip = (name: string) => graph.querySelector<HTMLElement>(`[data-chip="${name}"]`)!;
  const R = T.branch;
  const light = (tag: string | null) => {
    lightCode("branch", tag);
    lightCode("merge", tag);
  };

  const README1 = "# Shop\n";
  const README2 = "# Shop\nOpen 9 to 5.\n";
  const APP = 'console.log("open");\n';
  const LOGIN = "export const login = () => {};\n";
  const c1 = snapshot({ "README.md": README1 }, [], "Start the shop", BASE_TIME);
  const c2 = snapshot({ "README.md": README1, "app.js": APP }, [c1.commit.id], "Add the app", BASE_TIME + 600);
  const c3 = snapshot({ "README.md": README1, "app.js": APP, "login.js": LOGIN }, [c2.commit.id], "Add login", BASE_TIME + 1200);
  const c4 = snapshot({ "README.md": README2, "app.js": APP }, [c2.commit.id], "Add opening hours", BASE_TIME + 1800);
  const m = snapshot({ "README.md": README2, "app.js": APP, "login.js": LOGIN }, [c4.commit.id, c3.commit.id], "Merge branch 'feature'", BASE_TIME + 2400);

  type Key = "C1" | "C2" | "C3" | "C4" | "M";
  const IDS: Record<Key, string> = { C1: c1.commit.id, C2: c2.commit.id, C3: c3.commit.id, C4: c4.commit.id, M: m.commit.id };
  const H = 240;
  const POS: Record<Key, [number, number]> = { C1: [40, 80], C2: [120, 80], C3: [200, 150], C4: [280, 80], M: [360, 80] };
  const EDGES: [Key, Key][] = [["C1", "C2"], ["C2", "C3"], ["C2", "C4"], ["C4", "M"], ["C3", "M"]];
  const path = (a: Key, b: Key) => {
    const [ax, ay] = POS[a];
    const [bx, by] = POS[b];
    if (ay === by) return `M${ax} ${ay}H${bx}`;
    const mx = (ax + bx) / 2;
    return `M${ax} ${ay}C${mx} ${ay} ${mx} ${by} ${bx} ${by}`;
  };

  type Scene = { commits: Key[]; main: Key; feature: Key | null; head: "main" | "feature" };
  const SCENES: Scene[] = [
    { commits: ["C1", "C2"], main: "C2", feature: null, head: "main" },
    { commits: ["C1", "C2"], main: "C2", feature: "C2", head: "feature" },
    { commits: ["C1", "C2", "C3"], main: "C2", feature: "C3", head: "feature" },
    { commits: ["C1", "C2", "C3", "C4"], main: "C4", feature: "C3", head: "main" },
    { commits: ["C1", "C2", "C3", "C4", "M"], main: "M", feature: "C3", head: "main" },
    { commits: ["C1", "C2", "C3", "C4", "M"], main: "M", feature: null, head: "main" },
  ];
  let shown: Key[] = [];

  const place = (el: HTMLElement, key: Key | null, dy: number) => {
    el.toggleAttribute("data-on", key !== null);
    if (!key) return;
    const [x, y] = POS[key];
    el.style.transform = `translate(${x / 4}%, ${((y + dy) / H) * 100}%)`;
  };

  // Draws scene i. Commits and edges that weren't on screen before draw in, the rest stay put.
  function draw(i: number) {
    const s = SCENES[i];
    const fresh = s.commits.filter((k) => !shown.includes(k));
    edgesEl.innerHTML = EDGES.filter(([a, b]) => s.commits.includes(a) && s.commits.includes(b))
      .map(([a, b]) => `<path class="gt-edge${fresh.includes(b) ? " fresh" : ""}" d="${path(a, b)}" pathLength="1"/>`)
      .join("");
    commitsEl.innerHTML = s.commits
      .map((k) => {
        const [x, y] = POS[k];
        const tip = k === s.main || k === s.feature;
        return `<g class="gt-commit${fresh.includes(k) ? " fresh" : ""}${tip ? " tip" : ""}"><circle cx="${x}" cy="${y}" r="14"/><text x="${x}" y="${y}">${k}</text></g>`;
      })
      .join("");
    place(chip("main"), s.main, -34);
    place(chip("feature"), s.feature, 34);
    place(chip("head"), s.head === "main" ? s.main : s.feature, s.head === "main" ? -62 : 62);
    shown = s.commits;
  }

  const commitView = (key: Key, lines: string[]) => objectView(`${R.commitObject} ${key}`, IDS[key], lines, ["parent"]);

  const steps: Step[] = [
    {
      caption: R.start,
      button: R.newBranch,
      enter() {
        light(null);
        panel.innerHTML = refsView(R.refs, [
          ["refs/heads/main", IDS.C2],
          ["HEAD", "ref: refs/heads/main"],
        ]);
      },
    },
    {
      pending: R.switching,
      caption: R.created,
      button: R.commitFeature,
      async enter(ctx) {
        light("branch");
        panel.innerHTML = refsView(R.refs, [
          ["refs/heads/main", IDS.C2],
          ["refs/heads/feature", IDS.C2, true],
          ["HEAD", "ref: refs/heads/feature", true],
        ]);
        await ctx.wait(700);
      },
    },
    {
      pending: R.switching,
      caption: R.onFeature,
      button: R.commitMain,
      async enter(ctx) {
        light("commit");
        panel.innerHTML = `<div class="reveal">${commitView("C3", c3.commit.lines)}</div>`;
        await ctx.wait(1000);
      },
    },
    {
      pending: R.switching,
      caption: R.onMain,
      button: R.merge,
      async enter(ctx) {
        light("commit");
        panel.innerHTML = `<div class="reveal">${commitView("C4", c4.commit.lines)}</div>`;
        await ctx.wait(1000);
      },
    },
    {
      pending: R.merging,
      caption: R.merged,
      button: R.deleteBranch,
      async enter(ctx) {
        light("merge");
        panel.innerHTML = `<div class="compare" style="margin:0 0 16px"><div><span class="lab">${R.mergeBase}</span><span class="val">C2 ${short(IDS.C2)}</span></div><div><span class="lab">${R.files}</span><span class="val">${m.blobs.map((b) => b.name).join(", ")}</span></div></div><div class="reveal">${commitView("M", m.commit.lines)}</div>`;
        await ctx.wait(1000);
      },
    },
    {
      caption: R.deleted,
      button: R.startOver,
      async enter(ctx) {
        light("delete");
        panel.innerHTML = `${refsView(R.refs, [
          ["refs/heads/main", IDS.M],
          ["HEAD", "ref: refs/heads/main"],
        ])}${row(true, R.stillThere)}`;
        await ctx.wait(300);
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      // Start over draws in from scratch. Going back only drops commits, nothing animates again.
      if (i === 0) shown = [];
      else if (SCENES[i].commits.length < shown.length) shown = SCENES[i].commits;
      draw(i);
    },
  }).go(0);
  requestAnimationFrame(() => requestAnimationFrame(() => graph.classList.add("ready")));
}
