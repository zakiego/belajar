import "@ui-sdk/web/button";
import "@ui-sdk/web/checkbox";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Step } from "../../kit/runner";
import { label } from "../../kit/util";
import { copy } from "./copy";
import { ALGS, ORDER, type Use, type Verdict } from "./stack";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const STAGGER = 320;
// Each row says where the fact comes from, so the advisory and one person's reading of it never blur.
const facts = (rows: [string, string][], cls = "") =>
  `<div class="pqm-facts ${cls}">${rows.map(([lab, text], i) => `<div class="reveal" style="--d:${i * STAGGER}ms"><span class="lab">${lab}</span><span>${text}</span></div>`).join("")}</div>`;
const flags = (rows: string[]) => rows.map((text, i) => `<div class="check-row bad reveal" style="--d:${i * STAGGER}ms">${svg("x")}${text}</div>`).join("");

/* ---------- 01 From the advisory to a plan ---------- */
{
  const root = byId("pqm-flow");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const light = (tag: string | string[] | null) => lightCode("pqm-plan", tag);

  const steps: Step[] = [
    {
      caption: F.start,
      button: F.whyNow,
      enter() {
        light(null);
        flow.active("nsa");
        panel.innerHTML =
          label(F.askLabel, ` <b>${F.askDate}</b>`) +
          facts([
            [F.srcNsa, F.askWho],
            [F.srcNsa, F.askWhen],
            [F.srcNsa, F.askHarvest],
          ]);
      },
    },
    {
      pending: F.disclosing,
      caption: F.why,
      button: F.takeStock,
      async enter(ctx) {
        light(null);
        flow.active("labs");
        panel.innerHTML = label(F.whyLabel);
        await flow.move(ctx, "labs", "nsa", F.disclosure, "token");
        flow.active("nsa");
        panel.innerHTML =
          label(F.whyLabel) +
          facts([
            [F.srcNsa, F.whyDisclosed],
            [F.srcJoint, F.whyThreat],
            [F.srcReading, F.whyClassical],
          ]);
      },
    },
    {
      pending: F.sending,
      caption: F.inventory,
      button: F.whatsFlagged,
      async enter(ctx) {
        light("inventory");
        flow.active("nsa");
        panel.innerHTML = label(F.inventoryLabel);
        await flow.move(ctx, "nsa", "you", F.advisory, "token");
        flow.active("you");
        panel.innerHTML =
          label(F.inventoryLabel) +
          `<div class="pqm-uses">${[F.useKex, F.useSig, F.useCert].map((use, i) => `<span class="reveal" style="--d:${i * STAGGER}ms">${use}</span>`).join("")}</div>`;
      },
    },
    {
      caption: F.flagged,
      button: F.readIt,
      enter() {
        light("replace");
        flow.active("you");
        panel.innerHTML = label(F.flaggedLabel) + `<div class="pqm-flags">${flags([F.flagDsa, F.flagCurves, F.flagEddsa, F.flagDh, F.flagPairing])}</div>`;
      },
    },
    {
      caption: F.reading,
      button: F.whatBuysTime,
      enter() {
        light("replace");
        flow.active("you");
        panel.innerHTML =
          label(F.readingLabel) +
          facts(
            [
              ["P-256", F.readP256],
              ["Ed25519", F.readEd],
              ["X25519", F.readX],
              ["RSA", F.readRsa],
            ],
            "algs",
          );
      },
    },
    {
      caption: F.stopgap,
      button: F.whereItEnds,
      enter() {
        light("stopgap");
        flow.active("you");
        const rungs: [string, string][] = [
          ["ML-DSA", F.first],
          [F.rsaOrP384, F.second],
          ["RSA 2048", F.third],
        ];
        panel.innerHTML =
          label(F.stopgapLabel) +
          `<ol class="pqm-ladder">${rungs.map(([name, when], i) => `<li class="reveal" style="--d:${i * STAGGER}ms"><b>${name}</b><span>${when}</span></li>`).join("")}</ol>`;
      },
    },
    {
      caption: F.target,
      button: F.startOver,
      enter() {
        light("keep");
        flow.active("you");
        panel.innerHTML =
          label(F.targetLabel) +
          facts(
            [
              ["ML-KEM", F.forKex],
              ["ML-DSA", F.forSig],
              ["CNSA 2.0", F.cnsa],
              [F.hybrid, F.hybridOk],
            ],
            "algs",
          );
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Sort your own stack ---------- */
{
  const rowsEl = byId("pqm-rows");
  const status = byId("pqm-status");
  const picked: Record<Use, string[]> = { kex: [], sig: [] };

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };

  function paint(changed?: string) {
    const ids = [...picked.kex, ...picked.sig];
    const chosen = ALGS.filter((a) => ids.includes(a.id)).sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict));
    rowsEl.innerHTML = chosen
      .map((a) => `<div class="pqm-row ${a.verdict}${a.id === changed ? " new" : ""}"><span class="pqm-badge">${T.stack.verdict[a.verdict]}</span><b>${a.name}</b><span>${T.stack.why[a.id]}</span></div>`)
      .join("");
    if (!chosen.length) {
      setStatus("", T.stack.empty);
      lightCode("pqm-sort", null);
      return;
    }
    const count = (v: Verdict) => chosen.filter((a) => a.verdict === v).length;
    const [replace, stopgap, keep] = ORDER.map(count);
    if (replace) setStatus("bad", `${svg("x")}${T.stack.summary(replace, stopgap, keep)}`);
    else if (stopgap) setStatus("", T.stack.summary(replace, stopgap, keep));
    else setStatus("ok", `${svg("check")}${T.stack.clean}`);
    lightCode("pqm-sort", ORDER.filter(count));
  }

  for (const use of ["kex", "sig"] as const) {
    byId(`pqm-${use}`).addEventListener("valuechange", (e) => {
      const next = [...((e as CustomEvent<{ value: string[] }>).detail.value ?? [])];
      const changed = next.find((v) => !picked[use].includes(v));
      picked[use] = next;
      paint(changed);
    });
  }
  paint();
}
