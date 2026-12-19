import "@ui-sdk/web/field";
import "@ui-sdk/web/slider";
import "@ui-sdk/web/switch";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg, type IconName } from "../../kit/icons";
import { formatNumber, pageLocale, pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { flash, label } from "../../kit/util";
import {
  BASE_1993,
  BASE_2014,
  TID_BITS,
  TID_MAX,
  decode,
  deriveKey,
  groups,
  hex,
  kwhOf,
  randomKey,
  rolloverOf,
  tidAt,
  vendor,
  type Decoded,
} from "../prepaid-meter/sts";
import { copy } from "./copy";

const T = pick(copy);
const K = T.keys;
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, icon: IconName, text: string, cls = "reveal") =>
  `<div class="check-row ${ok ? "ok" : "bad"} ${cls}">${svg(icon)}<span>${text}</span></div>`;
const key16 = (k: bigint) => hex(k, 16).replace(/(.{4})(?=.)/g, "$1 ");
const dateText = (d: Date | number) =>
  new Date(d).toLocaleDateString(pageLocale() === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/* ---------- 01 One vending key, a key per meter ---------- */
{
  const root = byId("flow-keys");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const NUM_A = "45012345678";
  const NUM_B = "45098765432";
  // One vending key per page load. Nothing here is a real STS key.
  const vk = randomKey();
  const keyA = deriveKey(vk, NUM_A);
  const keyB = deriveKey(vk, NUM_B);
  const sell = vendor(vk);
  const light = (derive: string | string[] | null, meter: string | string[] | null) => {
    lightCode("derive", derive);
    lightCode("meter", meter);
  };
  const vkBlock = () => `${label(K.vendingKey)}<div class="mk-key">${key16(vk)}</div>`;
  const keyRow = (name: string, num: string, k: bigint, d = 0) =>
    `<div class="reveal" style="--d:${d}ms"><span class="lab">${name}</span><span class="val">${key16(k)} <small>${num}</small></span></div>`;
  const popcount = (n: bigint) => n.toString(2).replace(/0/g, "").length;

  // One meter's reading of the token: TID, kWh and the CRC it found against the one it wanted.
  const reading = (name: string, d: Decoded, good: boolean) => {
    if (!("cls" in d)) return "";
    const crc = good ? hex(d.crc, 4) : K.gotWant(hex(d.crc, 4), hex(d.want, 4));
    return `<div class="mk-col">${label(K.decryptsAs(name))}<div class="compare" style="margin-top:0">
        <div><span class="lab">${K.tid}</span><span class="val ${good ? "" : "mk-noise"}">${formatNumber(d.fields.tid)}</span></div>
        <div><span class="lab">${K.kwh}</span><span class="val ${good ? "" : "mk-noise"}">${kwhOf(d.fields.amount)}</span></div>
        <div><span class="lab">${K.crc}</span><span class="val ${good ? "mk-ok" : "bad"}">${crc}</span></div>
      </div></div>`;
  };

  const steps: Step[] = [
    {
      caption: K.start,
      button: K.makeA,
      enter() {
        light("vk", null);
        flow.active("hsm");
        panel.innerHTML = `${vkBlock()}<div class="compare">
            <div><span class="lab">${T.page.meterA}</span><span class="val">${NUM_A}</span></div>
            <div><span class="lab">${T.page.meterB}</span><span class="val">${NUM_B}</span></div>
            <div><span class="lab">${K.stored}</span><span class="val mk-dim">${K.none}</span></div>
          </div>`;
      },
    },
    {
      pending: K.making,
      caption: K.madeA,
      button: K.makeB,
      async enter(ctx) {
        light(["derive", "a"], null);
        flow.active("hsm");
        const p = pipe([
          { k: K.meterNumber, v: NUM_A },
          { op: `${K.encrypt} + XOR`, icon: "lock", dur: 1000, color: "var(--amber)" },
          { k: K.keyOf("A"), v: key16(keyA), cls: "mk-hl" },
        ]);
        panel.innerHTML = `${vkBlock()}${p.html}`;
        await ctx.wait(p.end);
        await flow.move(ctx, "hsm", "a", K.keyChip("A"), "token");
        flow.active(["hsm", "a"]);
        panel.insertAdjacentHTML("beforeend", row(true, "check", K.noStore));
      },
    },
    {
      pending: K.making,
      caption: K.madeB,
      button: K.sell,
      async enter(ctx) {
        light(["derive", "b"], null);
        flow.active(["hsm", "a"]);
        panel.innerHTML = `${vkBlock()}<div class="compare">${keyRow(K.keyOf("A"), NUM_A, keyA)}</div>`;
        await flow.move(ctx, "hsm", "b", K.keyChip("B"), "token");
        flow.active(["hsm", "a", "b"]);
        panel.querySelector(".compare")!.insertAdjacentHTML("beforeend", keyRow(K.keyOf("B"), NUM_B, keyB));
        panel.insertAdjacentHTML("beforeend", row(true, "split", K.diff(popcount(keyA ^ keyB))));
      },
    },
    {
      pending: K.selling,
      caption: K.sold,
      button: K.leak,
      async enter(ctx) {
        light(null, ["decrypt", "crc"]);
        flow.active("hsm");
        const t = sell(NUM_A, 20);
        panel.innerHTML = `${label(K.tokenFor)}<div class="mk-token">${groups(t.token)}</div>`;
        await flow.move(ctx, "hsm", "a", groups(t.token).slice(0, 9) + "…", "token");
        flow.active("a");
        await flow.move(ctx, "a", "b", groups(t.token).slice(0, 9) + "…", "bad");
        flow.active(["a", "b"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="mk-cols reveal">${reading(T.page.meterA, decode(t.token, keyA), true)}${reading(T.page.meterB, decode(t.token, keyB), false)}</div>` +
            row(true, "check", K.okA) +
            row(false, "x", K.badB),
        );
      },
    },
    {
      caption: K.leakCaption,
      button: K.startOver,
      enter() {
        light(["vk", "derive"], null);
        flow.active("hsm");
        panel.innerHTML = `<div class="compare" style="margin-top:0">
            <div class="reveal"><span class="lab">${K.leakA}</span><span class="val">${K.leakAVal}</span></div>
            <div class="reveal" style="--d:300ms"><span class="lab">${K.leakVk}</span><span class="val bad">${K.leakVkVal}</span></div>
          </div>${row(true, "lock", K.whereKeys)}`;
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 The 24-bit clock ---------- */
{
  const slider = byId("clock-slider");
  const sw = byId("clock-krn2");
  const dateEl = byId("clock-date");
  const tidEl = byId("clock-tid");
  const maxEl = byId("clock-max");
  const bitsEl = byId("clock-bits");
  const fill = byId("clock-fill");
  const status = byId("clock-status");
  const hint = byId("clock-hint");
  const START = 1993;
  let month = Number(slider.getAttribute("default-value") ?? 0);
  let krn2 = false;
  let last = "";

  maxEl.textContent = T.clock.of(formatNumber(TID_MAX));

  function paint() {
    const now = Date.UTC(START + Math.floor(month / 12), month % 12, 1);
    const base = krn2 ? BASE_2014 : BASE_1993;
    const end = rolloverOf(base);
    const tid = tidAt(now, base);
    const state = tid < 0 ? "early" : tid > TID_MAX ? "full" : "ok";
    const stored = state === "full" ? TID_MAX : Math.max(0, tid);

    dateEl.textContent = dateText(now);
    tidEl.textContent = formatNumber(tid);
    tidEl.classList.toggle("mk-bad", state === "full");
    const b = stored.toString(2).padStart(TID_BITS, "0");
    bitsEl.innerHTML = [...b].map((c, i) => `${i && i % 4 === 0 ? `<i></i>` : ""}<span class="${c === "1" ? (state === "full" ? "full" : "on") : ""}">${c}</span>`).join("");
    fill.style.transform = `scaleX(${Math.min(1, stored / TID_MAX)})`;
    fill.classList.toggle("full", state === "full");

    if (state === "early") {
      status.className = "status";
      status.innerHTML = `${svg("clock")}${T.clock.notYet(dateText(base))}`;
      hint.textContent = "";
    } else if (state === "full") {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${T.clock.full(dateText(end))}`;
      hint.textContent = `${T.clock.wraps(formatNumber(tid & TID_MAX))}. ${T.clock.switchHint}`;
    } else {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.clock.fine(dateText(end))}`;
      hint.textContent = krn2 ? T.clock.newBase(dateText(end)) : "";
    }

    const key = `${state}|${krn2}`;
    if (key !== last) {
      lightCode("clock", [krn2 ? "base2" : "base1", "count", ...(state === "full" ? ["full"] : [])]);
      flash(status);
      last = key;
    }
  }

  slider.addEventListener("valuechange", (e) => {
    month = Number((e as CustomEvent<{ value: number }>).detail.value);
    paint();
  });
  sw.addEventListener("checkedchange", (e) => {
    krn2 = !!(e as CustomEvent<{ value: boolean }>).detail.value;
    paint();
  });
  paint();
}
