import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { formatNumber, pick } from "../../kit/lang";
import { pipe } from "../../kit/pipe";
import { runner, type Step } from "../../kit/runner";
import { esc, flash, label } from "../../kit/util";
import { Meter, bin, deriveKey, groups, hex, kwhOf, layout, randomKey, vendor, type Bits, type Fields } from "./sts";
import { copy } from "./copy";

const T = pick(copy);
const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string, extra = "") => `<div class="check-row ${ok ? "ok" : "bad"}${extra}">${svg(ok ? "check" : "x")}<span>${text}</span></div>`;
const kwh = (n: number) => formatNumber(n);
const crcHex = (n: number) => `0x${hex(n, 4)}`;

// One utility and one meter per page load. Both demos sell to the same meter number.
const VENDING_KEY = randomKey();
const METER_NO = "14" + Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b % 10).join("");
const METER_KEY = deriveKey(VENDING_KEY, METER_NO);
const sell = vendor(VENDING_KEY);

// Field name, size and value, with what each one means.
function fieldRows(parts: Bits[]) {
  return `<div class="pm-fields">${parts
    .map(
      (p, i) =>
        `<div class="pm-field pm-${p.name} reveal" style="--d:${i * 120}ms"><span class="n">${T.fields[p.name]}</span><span class="b">${p.bits}</span><span class="v">${p.name === "crc" ? crcHex(p.value) : formatNumber(p.value)}</span><span class="h">${T.hints[p.name]}</span></div>`,
    )
    .join("")}</div>`;
}

// The bits in a row, coloured by field.
const bitString = (parts: Bits[]) => `<div class="pm-bitstring">${parts.map((p) => `<span class="pm-${p.name}">${bin(p.value, p.bits)}</span>`).join("")}</div>`;

/* ---------- 01 From payment to 20 digits ---------- */
{
  const root = byId("flow-meter");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  let sale = sell(METER_NO, 20);
  const light = (vend: string | string[] | null, meter: string | string[] | null) => {
    lightCode("pm-vend", vend);
    lightCode("pm-meter", meter);
  };
  const withoutCrc = (f: Fields) => layout(f).slice(0, 5);

  const steps: Step[] = [
    {
      caption: T.flow.start,
      button: T.flow.buy20,
      enter() {
        light(null, null);
        flow.active("meter");
        panel.innerHTML = `${label(T.page.meter)}<div class="compare" style="margin-top:0">
            <div><span class="lab">${T.flow.meterNo}</span><span class="val">${METER_NO}</span></div>
            <div><span class="lab">${T.flow.network}</span><span class="val pm-dim">${T.flow.none}</span></div>
            <div><span class="lab">${T.flow.key}</span><span class="val">${T.flow.keyInside}</span></div>
            <div><span class="lab">${T.flow.vendingKey}</span><span class="val">${T.flow.sameKey}</span></div>
          </div>`;
      },
    },
    {
      pending: T.flow.paying,
      caption: T.flow.packed,
      button: T.flow.addCrc,
      async enter(ctx) {
        light("fields", null);
        flow.active("you");
        panel.innerHTML = "";
        await flow.move(ctx, "you", "server", "20 kWh", "token");
        flow.active("server");
        sale = sell(METER_NO, 20);
        panel.innerHTML = `${label(T.flow.fieldsLabel, ` <b>2 + 4 + 4 + 24 + 16 = 50</b>`)}${fieldRows(withoutCrc(sale.fields))}`;
        await ctx.wait(800);
      },
    },
    {
      pending: T.flow.computing,
      caption: T.flow.crcAdded,
      button: T.flow.encryptIt,
      async enter(ctx) {
        light("crc", null);
        flow.active("server");
        const parts = layout(sale.fields);
        panel.innerHTML = `${label(T.flow.fieldsLabel, ` <b>50 + 16 = 66</b>`)}${fieldRows(parts)}
          <div class="reveal" style="--d:900ms;margin-top:16px">${label(T.flow.bitsLabel(66))}${bitString(parts)}</div>`;
        await ctx.wait(1200);
      },
    },
    {
      pending: T.flow.encrypting,
      caption: T.flow.encrypted,
      button: T.flow.typeIt,
      async enter(ctx) {
        light(["encrypt", "digits"], null);
        flow.active("server");
        const p = pipe([
          { k: T.flow.blockLabel, v: hex(sale.block, 16) },
          { op: T.flow.encrypt, icon: "key", dur: 1100, color: "var(--amber)" },
          { k: T.flow.cipherLabel, v: hex(sale.cipher, 16) },
        ]);
        panel.innerHTML = `${label(T.page.vending)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="reveal" style="margin-top:16px">${label(T.flow.asNumber)}<div class="pm-bitstring"><span class="pm-cls">00</span><span class="pm-cipher">${bin(sale.cipher, 64)}</span></div></div>`,
        );
        await ctx.wait(700);
        await flow.move(ctx, "server", "you", groups(sale.token).slice(0, 9) + "…", "token");
        flow.active("you");
        panel.insertAdjacentHTML("beforeend", `<div class="reveal" style="margin-top:16px">${label(T.flow.tokenLabel)}<div class="pm-token">${groups(sale.token)}</div></div>`);
      },
    },
    {
      pending: T.flow.typing,
      caption: T.flow.credited,
      button: T.flow.startOver,
      async enter(ctx) {
        light(null, ["parse", "decrypt", "crc", "tid", "credit"]);
        flow.active("you");
        panel.innerHTML = `${label(T.flow.tokenLabel)}<div class="pm-token">${groups(sale.token)}</div>`;
        await flow.move(ctx, "you", "meter", groups(sale.token).slice(0, 9) + "…", "token");
        flow.active("meter");
        // A fresh meter each time, so Back and Start over can enter the same token again.
        const meter = new Meter(METER_KEY);
        const r = meter.enter(sale.token);
        const p = pipe([
          { k: T.flow.cipherLabel, v: hex(sale.cipher, 16) },
          { op: T.flow.decrypt, icon: "key", dur: 1100, color: "var(--amber)" },
          { k: T.flow.blockLabel, v: hex(sale.block, 16) },
        ]);
        panel.innerHTML = `${label(T.page.meter, ` <b>${METER_NO}</b>`)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          row(r.ok, T.flow.crcMatch(crcHex(sale.crc)), " reveal") +
            row(r.ok, T.flow.tidNew(formatNumber(sale.fields.tid)), " reveal") +
            row(r.ok, T.flow.added(kwh(kwhOf(sale.fields.amount))), " reveal"),
        );
      },
    },
  ];
  runner(root, steps).go(0);
}

/* ---------- 02 Type a token into the meter ---------- */
{
  const meter = new Meter(METER_KEY, 4);
  const input = byId("pm-input") as HTMLInputElement;
  const amountNow = byId("pm-amount-now");
  const receipts = byId("pm-receipts");
  const balance = byId("pm-balance");
  const fieldsEl = byId("pm-decoded");
  const memoryEl = byId("pm-memory");
  const status = byId("pm-status");
  const bought: { token: string; kwh: number; tid: number }[] = [];
  let amount = 20;
  let accepted = 0;

  const setStatus = (cls: string, html: string) => {
    status.className = `status ${cls}`;
    status.innerHTML = html;
  };

  function paintReceipts() {
    receipts.innerHTML = bought.length
      ? bought
          .map((b) => `<div class="pm-receipt"><span class="t">${groups(b.token)}</span><span class="k">${kwh(b.kwh)} kWh · TID ${formatNumber(b.tid)}</span></div>`)
          .join("")
      : `<p class="pm-dim pm-small">${T.live.noTokens}</p>`;
  }

  function paintMeter() {
    balance.textContent = `${kwh(meter.balance)} kWh`;
    memoryEl.innerHTML = meter.used.length
      ? meter.used.map((t, i) => `<span class="pm-tid">${formatNumber(t)}${i === 0 ? ` <small>${T.live.newest}</small>` : ""}</span>`).join("")
      : `<span class="pm-dim">${T.live.empty}</span>`;
  }

  function paintDecoded(f: Fields | null, crc: number, want: number) {
    if (!f) {
      fieldsEl.innerHTML = `<div><span class="lab">${T.fields.tid}</span><span class="val pm-dim">·</span></div><div><span class="lab">${T.fields.amount}</span><span class="val pm-dim">·</span></div><div><span class="lab">${T.fields.crc}</span><span class="val pm-dim">·</span></div>`;
      return;
    }
    const ok = crc === want;
    fieldsEl.innerHTML = `
      <div><span class="lab">${T.fields.cls} / ${T.fields.sub}</span><span class="val">${f.cls} / ${f.sub}</span></div>
      <div><span class="lab">${T.fields.tid}</span><span class="val">${formatNumber(f.tid)}</span></div>
      <div><span class="lab">${T.fields.amount}</span><span class="val">${kwh(kwhOf(f.amount))} kWh</span></div>
      <div><span class="lab">${T.fields.crc}</span><span class="val ${ok ? "pm-ok" : "bad"}">${crcHex(crc)} ${T.live.read} · ${crcHex(want)} ${T.live.computed}</span></div>`;
  }

  function enter() {
    const digits = input.value.replace(/\D/g, "");
    if (!digits) {
      setStatus("", T.live.idle);
      return;
    }
    const r = meter.enter(digits);
    const d = r.decoded;
    paintDecoded("fields" in d ? d.fields : null, "crc" in d ? d.crc : 0, "want" in d ? d.want : 0);
    if (r.ok) {
      accepted++;
      setStatus("ok", `${svg("check")}${T.live.ok(kwh(r.kwh))}`);
      lightCode("pm-check", ["parse", "decrypt", "crc", "tid", "old", "credit"]);
      input.value = "";
    } else {
      const tid = "fields" in d ? formatNumber(d.fields.tid) : "";
      const msg =
        r.reason === "length"
          ? T.live.length(digits.length)
          : r.reason === "range"
            ? T.live.range
            : r.reason === "crc"
              ? T.live.crc
              : r.reason === "class"
                ? T.live.cls
                : r.reason === "used"
                  ? T.live.used(tid)
                  : T.live.old;
      setStatus("bad", `${svg("x")}${esc(msg)}`);
      const tags = { length: "parse", range: "parse", crc: ["decrypt", "crc"], class: ["decrypt", "crc"], used: ["decrypt", "crc", "tid"], old: ["decrypt", "crc", "tid", "old"] }[r.reason];
      lightCode("pm-check", tags);
    }
    paintMeter();
    flash(fieldsEl);
    if (r.ok) flash(balance);
    if (r.ok && accepted === 1) byId("pm-next").hidden = false;
  }

  byId("pm-amount").addEventListener("valuechange", (e) => {
    amount = Number((e as CustomEvent<{ value: number }>).detail.value);
    amountNow.textContent = `${amount} kWh`;
  });
  byId("pm-buy").addEventListener("action", () => {
    const s = sell(METER_NO, amount);
    bought.unshift({ token: s.token, kwh: kwhOf(s.fields.amount), tid: s.fields.tid });
    bought.splice(6);
    paintReceipts();
    flash(receipts.firstElementChild);
  });
  byId("pm-enter").addEventListener("action", enter);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") enter();
  });

  paintReceipts();
  paintMeter();
  paintDecoded(null, 0, 0);
  setStatus("", T.live.idle);
}
