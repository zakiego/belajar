import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/slider";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label } from "../../kit/util";
import { evaluate, hex, murmur3, type Flag, type User } from "./flags";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;

/* ---------- 01 Ship dark, then roll out ---------- */
{
  const root = byId("flow-flags");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const F = T.flow;
  const KEY = "new-checkout";
  // Picked so the buckets spread out: zahra 3, joko 22, ana 36, citra 57, wati 93. dewi is staff.
  const USERS: User[] = [{ id: "dewi", group: "staff" }, { id: "zahra" }, { id: "joko" }, { id: "ana" }, { id: "citra" }, { id: "wati" }];
  const light = (tag: string | string[] | null) => {
    lightCode("checkout", tag);
    lightCode("config", tag);
  };
  const flagAt = (enabled: boolean, groups: string[], rollout: number): Flag => ({ key: KEY, enabled, groups, rollout });

  // The users and what each one gets. `before` marks users who already had it at the last rollout.
  function table(flag: Flag, showBucket: boolean, before?: Flag) {
    const head = `<div class="ff-head"><span>${F.user}</span><span>${F.group}</span><span>${F.bucket}</span><span>${F.gets}</span></div>`;
    const rows = USERS.map((u) => {
      const r = evaluate(flag, u);
      const was = before ? evaluate(before, u).on : false;
      const tag = r.on && was && r.reason === "rollout-in" ? ` <span class="ff-muted">${F.stillIn}</span>` : "";
      const b = showBucket && u.group !== "staff" ? `<span class="${r.reason === "rollout-in" ? "ff-in" : ""}">${r.bucket}</span>` : `<span class="ff-muted">${r.bucket}</span>`;
      return `<div><span>${u.id}</span><span class="ff-muted">${u.group ?? ""}</span>${b}<span><b class="ff-gets ${r.on ? "on" : ""}">${r.on ? F.newCheckout : F.oldCheckout}</b>${tag}</span></div>`;
    }).join("");
    return `<div class="ff-users">${head}${rows}</div>`;
  }
  const configView = (flag: Flag, hl: string) =>
    `${label(F.config)}<pre class="json">${jsonHtml({ enabled: flag.enabled, groups: flag.groups.join(", ") || "none", rollout: flag.rollout }, hl)}</pre>`;
  // You change the config, the flag service pushes it to the app.
  async function publish(ctx: Ctx, chip: string, version: number, kind: "token" | "bad" = "token") {
    flow.active("you");
    await flow.move(ctx, "you", "flags", chip, kind);
    flow.active("flags");
    await flow.move(ctx, "flags", "app", F.configChip(version), "token");
    flow.active(["app", "users"]);
  }

  const STAFF = flagAt(true, ["staff"], 0);
  const AT10 = flagAt(true, ["staff"], 10);
  const AT50 = flagAt(true, ["staff"], 50);
  const OFF = flagAt(false, ["staff"], 50);

  const steps: Step[] = [
    {
      caption: F.dark,
      button: F.staff,
      enter() {
        light(["eval", "old"]);
        flow.active(["app", "users"]);
        panel.innerHTML = table(flagAt(true, [], 0), false);
      },
    },
    {
      pending: F.saving,
      caption: F.staffOn,
      button: F.to10,
      async enter(ctx) {
        light(["eval", "staff", "new"]);
        panel.innerHTML = configView(STAFF, "groups");
        await publish(ctx, "groups: staff", 2);
        panel.innerHTML = `<div class="reveal">${table(STAFF, false)}</div>`;
      },
    },
    {
      pending: F.saving,
      caption: F.at10,
      button: F.to50,
      async enter(ctx) {
        light(["eval", "rollout", "new"]);
        panel.innerHTML = configView(AT10, "rollout");
        await publish(ctx, "rollout: 10", 3);
        panel.innerHTML = `<div class="reveal">${table(AT10, true)}</div>`;
      },
    },
    {
      pending: F.saving,
      caption: F.at50,
      button: F.errors,
      async enter(ctx) {
        light(["eval", "rollout", "new"]);
        panel.innerHTML = configView(AT50, "rollout");
        await publish(ctx, "rollout: 50", 4);
        panel.innerHTML = `<div class="reveal">${table(AT50, true, AT10)}</div>`;
      },
    },
    {
      pending: F.reporting,
      caption: F.errorsUp,
      button: F.kill,
      async enter(ctx) {
        light("new");
        flow.active(["app", "users"]);
        panel.innerHTML = table(AT50, true);
        await flow.move(ctx, "app", "you", F.errChip, "bad");
        flow.active("you");
        panel.innerHTML = `<div class="reveal">${label(F.errorRate)}<div class="compare" style="margin-top:0">
          <div><span class="lab">${F.oldErr}</span><span class="val">0.2%</span></div>
          <div><span class="lab">${F.newErr}</span><span class="val bad">4.1%</span></div>
        </div></div>`;
      },
    },
    {
      pending: F.killing,
      caption: F.killed,
      button: F.startOver,
      async enter(ctx) {
        light(["kill", "old"]);
        panel.innerHTML = configView(OFF, "enabled");
        await publish(ctx, "enabled: false", 5, "bad");
        panel.innerHTML = `<div class="reveal">${table(OFF, true)}</div>`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Roll out by percent ---------- */
{
  const grid = byId("ff-grid");
  const countEl = byId("ff-count");
  const rolloutNow = byId("ff-rollout-now");
  const input = byId("ff-input") as HTMLInputElement;
  const traceEl = byId("ff-trace");
  const status = byId("ff-status");
  const R = T.roll;
  const flag: Flag = { key: "new-checkout", enabled: true, groups: [], rollout: 0 };
  const ids = Array.from({ length: 100 }, (_, k) => `user-${k + 1}`);
  grid.innerHTML = ids.map((id) => `<span class="ff-cell" data-id="${id}" title="${id}"></span>`).join("");
  const cells = [...grid.children] as HTMLElement[];
  let was = new Set<string>();

  function trace() {
    const id = input.value.trim();
    cells.forEach((c) => c.toggleAttribute("data-picked", c.dataset.id === id));
    if (!id) {
      traceEl.innerHTML = `<p class="ff-hint">${R.typeUser}</p>`;
      return;
    }
    const r = evaluate(flag, { id });
    const h = murmur3(`${flag.key}:${id}`);
    const rule = r.reason === "off" ? R.killed : r.reason === "rollout-in" ? R.inBucket(r.bucket, flag.rollout) : R.outBucket(r.bucket, flag.rollout);
    traceEl.innerHTML = `<div class="compare" style="margin-top:0">
      <div><span class="lab">${R.input}</span><span class="val">"${esc(flag.key)}:${esc(id)}"</span></div>
      <div><span class="lab">murmur3</span><span class="val">${hex(h)} = ${h}</span></div>
      <div><span class="lab">% 100</span><span class="val">${r.bucket}</span></div>
      <div><span class="lab">${R.rule}</span><span class="val ${r.on ? "ff-in" : ""}">${esc(rule)}</span></div>
    </div>`;
  }

  function paint() {
    const now = new Set<string>();
    cells.forEach((c) => {
      const on = evaluate(flag, { id: c.dataset.id! }).on;
      if (on) now.add(c.dataset.id!);
      c.toggleAttribute("data-on", on);
      if (on && !was.has(c.dataset.id!)) flash(c);
    });
    was = now;
    rolloutNow.innerHTML = `${flag.rollout}<small>%</small>`;
    countEl.textContent = R.onFor(now.size);
    status.className = `status ${flag.enabled ? "ok" : "bad"}`;
    status.innerHTML = flag.enabled ? `${svg("users")}${R.onFor(now.size)}` : `${svg("x")}${R.allOff}`;
    lightCode("evaluate", flag.enabled ? ["bucket", "rollout"] : "kill");
    lightCode("why", "hash");
    trace();
  }

  byId("ff-flag").addEventListener("valuechange", (e) => {
    flag.key = (e as CustomEvent<{ value: string | null }>).detail.value ?? flag.key;
    // A different flag hashes differently, so start fresh instead of flashing everyone
    was = new Set(ids.filter((id) => evaluate(flag, { id }).on));
    paint();
  });
  byId("ff-enabled").addEventListener("checkedchange", (e) => {
    flag.enabled = !!(e as CustomEvent<{ value: boolean }>).detail.value;
    paint();
  });
  byId("ff-rollout").addEventListener("valuechange", (e) => {
    flag.rollout = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  input.addEventListener("input", trace);
  paint();
  lightCode("evaluate", null);
  lightCode("why", null);
}
