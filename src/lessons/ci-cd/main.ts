import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, reducedMotion } from "../../kit/util";
import { DIFF, STAGES, runTests, shortSha, type Change, type StageKey, type StageState } from "./pipeline";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string) => `<div class="check-row ${ok ? "ok" : "bad"} reveal">${svg(ok ? "check" : "x")}${text}</div>`;

// The pipeline as a list of stages. Each row's state drives its icon, text and progress bar.
const stageIcon = (s: StageState) => (s === "ok" ? svg("check") : s === "fail" ? svg("x") : s === "run" ? svg("timer") : "<i></i>");
const stageText = (s: StageState, secs: number, note = "") =>
  s === "ok" || s === "fail" ? `${secs} s` : s === "run" ? T.stage.running : s === "skip" ? note || T.stage.skipped : "";
const stagesHtml = (states: Partial<Record<StageKey, StageState>> = {}) =>
  `<div class="ci-stages">${STAGES.map(({ key, cmd, secs }) => {
    const s = states[key] ?? "idle";
    return `<div class="ci-stage" data-stage="${key}" data-state="${s}"><span class="ci-icon">${stageIcon(s)}</span><span class="ci-name">${T.stage[key]}</span><span class="ci-cmd">${cmd}</span><span class="ci-st">${stageText(s, secs)}</span><b class="ci-bar"></b></div>`;
  }).join("")}</div>`;
function setStage(scope: HTMLElement, key: StageKey, s: StageState, note = "") {
  const el = scope.querySelector<HTMLElement>(`[data-stage="${key}"]`);
  if (!el) return;
  el.dataset.state = s;
  el.querySelector(".ci-icon")!.innerHTML = stageIcon(s);
  el.querySelector(".ci-st")!.textContent = stageText(s, STAGES.find((x) => x.key === key)!.secs, note);
}

/* ---------- 01 From git push to production ---------- */
{
  const root = byId("flow-ci");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const GOOD = "a41f9c2";
  const BAD = "5be81d0";
  const light = (tag: string | string[] | null) => {
    lightCode("deploy", tag);
    lightCode("runner", tag);
  };
  const done = (upTo: number) => Object.fromEntries(STAGES.slice(0, upTo).map((s) => [s.key, "ok"])) as Partial<Record<StageKey, StageState>>;
  const ofStages = (upTo: number, running?: StageKey) => {
    const states = done(upTo);
    if (running) states[running] = "run";
    return `${label(T.page.pipeline)}${stagesHtml(states)}`;
  };
  // A stage runs: its row fills while the step waits, then turns green.
  async function stage(ctx: Ctx, upTo: number, key: StageKey, ms: number) {
    panel.innerHTML = ofStages(upTo, key);
    panel.querySelector<HTMLElement>(`[data-stage="${key}"]`)!.style.setProperty("--dur", `${ms}ms`);
    await ctx.wait(ms);
    setStage(panel, key, "ok");
  }
  const pipeBelow = (html: string) => panel.insertAdjacentHTML("beforeend", `<div style="margin-top:20px">${html}</div>`);

  const steps: Step[] = [
    {
      caption: F.ready,
      button: F.gitPush,
      enter() {
        light(null);
        flow.active("dev");
        panel.innerHTML = `<div class="compare" style="margin:0 0 20px">
          <div><span class="lab">${F.commit}</span><span class="val">${GOOD} main</span></div>
          <div><span class="lab">${F.message}</span><span class="val">${F.fixMessage}</span></div>
          <div><span class="lab">${F.prod}</span><span class="val">7d03be1</span></div>
        </div>${ofStages(0)}`;
      },
    },
    {
      pending: F.pushing,
      caption: F.pushed,
      button: F.startRun,
      async enter(ctx) {
        light("push");
        flow.active("dev");
        panel.innerHTML = "";
        await flow.move(ctx, "dev", "host", `push main ${GOOD}`);
        flow.active("host");
        panel.innerHTML = `<div class="reveal">${label(F.event)}<pre class="json">${jsonHtml({ ref: "refs/heads/main", after: `${GOOD}e0b7…` }, "ref")}</pre></div>${row(true, F.matches)}`;
      },
    },
    {
      pending: F.waiting,
      caption: F.checkedOut,
      button: F.install,
      async enter(ctx) {
        light("runner");
        flow.active("host");
        panel.innerHTML = ofStages(0);
        await flow.move(ctx, "host", "runner", "job: ship", "token");
        flow.active("runner");
        await stage(ctx, 0, "checkout", 900);
      },
    },
    {
      pending: F.installing,
      caption: F.installed,
      button: F.test,
      async enter(ctx) {
        light("install");
        flow.active("runner");
        const p = pipe([
          { k: "lockfile", v: "package-lock.json" },
          { op: "npm ci", icon: "archive", dur: 1200, color: "var(--amber)" },
          { k: "node_modules", v: F.packages(214) },
        ]);
        const work = stage(ctx, 1, "install", p.end);
        pipeBelow(p.html);
        await work;
      },
    },
    {
      pending: F.testing,
      caption: F.tested,
      button: F.build,
      async enter(ctx) {
        light("test");
        flow.active("runner");
        const p = pipe([
          { k: "tests", v: "42" },
          { op: "npm test", icon: "list-checks", dur: 1000, color: "var(--green)" },
          { k: "result", v: F.passed(42), cls: "ci-ok" },
        ]);
        const work = stage(ctx, 2, "test", p.end);
        pipeBelow(p.html);
        await work;
      },
    },
    {
      pending: F.building,
      caption: F.built,
      button: F.deploy,
      async enter(ctx) {
        light("build");
        flow.active("runner");
        const p = pipe([
          { k: "src/", v: "38 files" },
          { op: "build", icon: "cog", dur: 1000, color: "var(--amber)" },
          { k: "dist/", v: "312 KB" },
        ]);
        const work = stage(ctx, 3, "build", p.end);
        pipeBelow(p.html);
        await work;
      },
    },
    {
      pending: F.deploying,
      caption: F.deployed,
      button: F.pushBad,
      async enter(ctx) {
        light("deploy");
        flow.active("runner");
        panel.innerHTML = ofStages(4, "deploy");
        panel.querySelector<HTMLElement>('[data-stage="deploy"]')!.style.setProperty("--dur", "2400ms");
        await flow.move(ctx, "runner", "prod", `dist/ ${GOOD}`, "ok");
        setStage(panel, "deploy", "ok");
        flow.active("prod");
      },
    },
    {
      pending: F.running,
      caption: F.failed,
      button: F.startOver,
      async enter(ctx) {
        light(null);
        flow.active("dev");
        panel.innerHTML = `<div class="compare" style="margin:0 0 20px">
          <div><span class="lab">${F.commit}</span><span class="val">${BAD} main</span></div>
          <div><span class="lab">${F.message}</span><span class="val">${F.badMessage}</span></div>
        </div>${ofStages(0)}`;
        await flow.move(ctx, "dev", "runner", `push main ${BAD}`);
        flow.active("runner");
        for (const key of ["checkout", "install"] as StageKey[]) {
          setStage(panel, key, "run");
          await ctx.wait(500);
          setStage(panel, key, "ok");
        }
        light("fail");
        setStage(panel, "test", "run");
        await ctx.wait(700);
        setStage(panel, "test", "fail");
        setStage(panel, "build", "skip");
        setStage(panel, "deploy", "skip");
        panel.insertAdjacentHTML("beforeend", row(false, `total(1050): ${esc(T.push.expected(1166, 1165))}`));
        await flow.move(ctx, "runner", "dev", F.failedChip, "bad");
        flow.active("dev");
        panel.insertAdjacentHTML("beforeend", row(true, F.prodKept));
      },
    },
  ];
  runner(root, steps, {
    scene(i) {
      flow.node("prod").toggleAttribute("data-dim", i === 7);
    },
  }).go(0);
}

/* ---------- 02 Push a change ---------- */
{
  const stagesEl = byId("ci-stages");
  const diffEl = byId("ci-diff");
  const testsEl = byId("ci-tests");
  const status = byId("ci-status");
  const prodEl = byId("ci-prod");
  const pushWrap = byId("ci-push");
  const P = T.push;
  const NAMES = { t1: P.t1, t2: P.t2, t3: P.t3 };
  const WAIT: Record<StageKey, number> = { checkout: 400, install: 900, test: 800, build: 700, deploy: 700 };
  let branch = "main";
  let change: Change = "docs";
  let version = 12;
  let pushes = 0;
  let gen = 0;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));

  function paintDiff() {
    const d = DIFF[change];
    diffEl.innerHTML = `<span class="ci-file">${d.file}</span>\n<span class="ci-minus">- ${esc(d.minus)}</span>\n<span class="ci-plus">+ ${esc(d.plus)}</span>`;
  }
  function idle() {
    gen++;
    stagesEl.innerHTML = stagesHtml();
    testsEl.innerHTML = "";
    status.className = "status";
    status.textContent = P.pushToRun;
    pushWrap.toggleAttribute("disabled", false);
    lightCode("ci", null);
    lightCode("test", null);
  }

  async function run() {
    const g = ++gen;
    pushes += 1;
    const sha = shortSha(`${branch}|${change}|${pushes}`);
    const results = runTests(change);
    const failed = results.filter((r) => !r.ok);
    const tags = ["push"];
    pushWrap.toggleAttribute("disabled", true);
    stagesEl.innerHTML = stagesHtml();
    testsEl.innerHTML = "";
    status.className = "status";
    status.textContent = `${branch} ${sha}`;
    lightCode("test", null);
    let stopped = false;

    for (const { key } of STAGES) {
      if (stopped) {
        setStage(stagesEl, key, "skip");
        continue;
      }
      if (key === "deploy" && branch !== "main") {
        tags.push("branch");
        lightCode("ci", tags);
        setStage(stagesEl, key, "skip", P.notMainShort);
        continue;
      }
      tags.push(...(key === "deploy" ? ["branch", key] : [key]));
      lightCode("ci", tags);
      setStage(stagesEl, key, "run");
      stagesEl.querySelector<HTMLElement>(`[data-stage="${key}"]`)!.style.setProperty("--dur", `${WAIT[key]}ms`);
      await wait(WAIT[key]);
      if (g !== gen) return;
      if (key === "test") {
        testsEl.innerHTML = results
          .map((r) => row(r.ok, `${NAMES[r.key]}${r.ok ? "" : ` <span class="ci-why">total(${r.input}): ${esc(P.expected(r.want, r.got))}</span>`}`))
          .join("");
        lightCode("test", failed.length ? failed.map((r) => r.key) : results.map((r) => r.key));
        if (failed.length) {
          setStage(stagesEl, key, "fail");
          stopped = true;
          continue;
        }
      }
      setStage(stagesEl, key, "ok");
    }

    if (failed.length) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${P.blocked(failed.length)}`;
    } else if (branch === "main") {
      version += 1;
      prodEl.textContent = `v${version} · ${sha}`;
      flash(prodEl);
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${P.deployed(`v${version}`)}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${P.notMain}`;
    }
    pushWrap.toggleAttribute("disabled", false);
  }

  byId("ci-branch").addEventListener("valuechange", (e) => {
    branch = (e as CustomEvent<{ value: string | null }>).detail.value ?? branch;
    idle();
  });
  byId("ci-change").addEventListener("valuechange", (e) => {
    change = ((e as CustomEvent<{ value: string | null }>).detail.value ?? change) as Change;
    paintDiff();
    idle();
  });
  pushWrap.addEventListener("action", () => {
    if (!pushWrap.hasAttribute("disabled")) run();
  });
  paintDiff();
  idle();
}
