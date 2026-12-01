import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { pick } from "../../kit/lang";
import { svg } from "../../kit/icons";
import { pipe, type PipeNode } from "../../kit/pipe";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, flash, jsonHtml, label, short } from "../../kit/util";
import {
  EVIL_LINE,
  FILE_NAME,
  LEAKED,
  WORDS,
  bits,
  bytesOf,
  fileLines,
  fileText,
  hex,
  randomHex,
  sha256,
  sha256Hex,
  textFor,
  type SizeKind,
} from "./hash";
import { copy } from "./copy";

const T = pick(copy);

const OPS = {
  sha: (dur = 1100): PipeNode => ({ op: "SHA-256", icon: "hash", dur, color: "var(--amber)" }),
};
const byId = (id: string) => document.getElementById(id)!;
const FIELD_ATTRS = `data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" autocomplete="off" autocapitalize="off" spellcheck="false"`;

/* ---------- 01 Avalanche ---------- */
{
  const a = byId("text-a") as HTMLInputElement;
  const b = byId("text-b") as HTMLInputElement;
  const digestA = byId("digest-a");
  const digestB = byId("digest-b");
  const grid = byId("bitgrid");
  const status = byId("diff-status");
  const copyWrap = byId("copy-wrap");
  grid.innerHTML = "<i></i>".repeat(256);
  const cells = [...grid.children] as HTMLElement[];
  let seq = 0;

  // The second digest, with every hex character that differs from the first one lit.
  const diffHtml = (mine: string, other: string) =>
    [...mine].map((c, i) => (c === other[i] ? `<span class="same">${c}</span>` : `<span class="d">${c}</span>`)).join("");
  const lettersApart = (x: string, y: string) => {
    if (x.length !== y.length) return null;
    return [...x].filter((c, i) => c !== y[i]).length;
  };

  async function paint() {
    const id = ++seq;
    const [ha, hb] = await Promise.all([a.value ? sha256(a.value) : null, b.value ? sha256(b.value) : null]);
    if (id !== seq) return;
    copyWrap.toggleAttribute("disabled", !a.value);
    const hexA = ha ? hex(ha) : "";
    const hexB = hb ? hex(hb) : "";
    digestA.textContent = hexA;
    digestB.innerHTML = hexB && hexA ? diffHtml(hexB, hexA) : esc(hexB);

    const bitsA = ha && hb ? bits(ha) : null;
    const bitsB = ha && hb ? bits(hb) : null;
    let flipped = 0;
    cells.forEach((cell, i) => {
      const flip = !!bitsA && bitsA[i] !== bitsB![i];
      if (flip) flipped++;
      cell.classList.toggle("flip", flip);
    });

    if (!a.value) {
      status.className = "status";
      status.textContent = T.avalanche.writeSome;
      lightCode("sha", null);
      lightCode("avalanche", null);
      return;
    }
    lightCode("sha", ["encode", "digest", "hex"]);
    if (!b.value) {
      status.className = "status";
      status.textContent = T.avalanche.copyBelow;
      lightCode("avalanche", "a");
      return;
    }
    lightCode("avalanche", ["a", "b", "diff"]);
    if (a.value === b.value) {
      status.className = "status ok";
      status.innerHTML = `${svg("check")}${T.avalanche.sameText}`;
      return;
    }
    const apart = lettersApart(a.value, b.value);
    const pct = Math.round((flipped / 256) * 100);
    status.className = "status flip";
    status.textContent = T.avalanche.flipped(apart === null ? T.avalanche.differentText : T.avalanche.lettersApart(apart), flipped, pct);
  }

  a.addEventListener("input", () => paint().then(() => flash(digestA)));
  b.addEventListener("input", () => paint().then(() => flash(digestB)));
  copyWrap.addEventListener("action", () => {
    if (!a.value) return;
    b.value = a.value;
    b.focus();
    b.setSelectionRange(b.value.length, b.value.length);
    paint();
  });
  paint();
}

/* ---------- 02 Fixed size ---------- */
{
  const picker = byId("size-input");
  const preview = byId("size-preview");
  const digestEl = byId("size-digest");
  const barIn = byId("bar-in");
  const barOut = byId("bar-out");
  const numIn = byId("num-in");
  const MAX = 1_000_000;
  // Log scale, so 1 byte and 1,000,000 bytes both fit on one bar.
  const scale = (n: number) => Math.max(0.02, Math.log10(n + 1) / Math.log10(MAX + 1));
  let kind: SizeKind = "letter";
  let seq = 0;
  let first = true;

  async function paint() {
    const id = ++seq;
    const text = textFor(kind);
    const bytes = bytesOf(text);
    const digest = await sha256(bytes);
    if (id !== seq) return;
    preview.textContent = short(text, 160);
    digestEl.textContent = hex(digest);
    numIn.textContent = T.size.bytes(bytes.length);
    barIn.style.transform = `scaleX(${scale(bytes.length)})`;
    barOut.style.transform = `scaleX(${scale(digest.length)})`;
    lightCode("size", [kind, "out"]);
    if (!first) flash(digestEl);
    // Bars slide only when the visitor picks a size, not on load.
    else requestAnimationFrame(() => requestAnimationFrame(() => barIn.closest(".sizes")!.classList.add("ready")));
    first = false;
  }

  picker.addEventListener("valuechange", (e) => {
    kind = ((e as CustomEvent<{ value: string | null }>).detail.value ?? kind) as SizeKind;
    paint();
  });
  paint();
}

/* ---------- 03 Checksum ---------- */
{
  const root = byId("flow-checksum");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const state = { tampered: false, mine: "", published: "", match: false };
  const light = (tag: string | string[] | null) => lightCode("download", tag);
  const fileHtml = (tampered: boolean) =>
    `<pre class="wire">${fileLines(tampered)
      .map((l) => (l === EVIL_LINE ? `<span class="hl">${esc(l)}</span>` : esc(l)))
      .join("\n")}</pre>`;

  const steps: Step[] = [
    {
      caption: T.checksum.pick,
      button: T.checksum.download,
      enter() {
        light(null);
        flow.active("mirror");
        panel.innerHTML = `<ui-field class="field" style="margin-bottom:16px"><ui-field-label>${T.checksum.mirrorSends}</ui-field-label>
            <ui-segmented-control default-value="${state.tampered ? "tampered" : "real"}">
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="real">${T.checksum.realFile}</ui-segmented-control-item>
              <ui-segmented-control-item value="tampered">${T.checksum.changedFile}</ui-segmented-control-item>
            </ui-segmented-control></ui-field>
          ${label(FILE_NAME)}<div data-file>${fileHtml(state.tampered)}</div>`;
        const file = panel.querySelector<HTMLElement>("[data-file]")!;
        panel.querySelector("ui-segmented-control")!.addEventListener("valuechange", (e) => {
          const v = (e as CustomEvent<{ value: string | null }>).detail.value;
          if (!v) return;
          state.tampered = v === "tampered";
          file.innerHTML = fileHtml(state.tampered);
        });
      },
    },
    {
      pending: T.checksum.downloading,
      caption: T.checksum.arrived,
      button: T.checksum.hashFile,
      async enter(ctx) {
        light("download");
        flow.active("mirror");
        panel.innerHTML = `${label(T.checksum.downloadingLabel, ` <b>${FILE_NAME}</b>`)}`;
        await flow.move(ctx, "mirror", "you", FILE_NAME, state.tampered ? "bad" : "");
        flow.active("you");
        const bytes = bytesOf(fileText(state.tampered));
        panel.innerHTML = `${label(T.checksum.yourCopy, ` <b>${FILE_NAME}, ${T.size.bytes(bytes.length)}</b>`)}
          <p class="hexdump reveal">${(hex(bytes.slice(0, 64)).match(/.{1,4}/g) ?? []).join(" ")} …</p>
          <p class="note reveal" style="--d:300ms">${svg("warning")}${T.checksum.changedByte}</p>`;
      },
    },
    {
      pending: T.checksum.hashing,
      caption: T.checksum.hashesBytes,
      button: T.checksum.getOfficial,
      async enter(ctx) {
        light("hash");
        flow.active("you");
        state.mine = await ctx.run(sha256Hex(fileText(state.tampered)));
        const p = pipe([{ k: T.checksum.file, v: FILE_NAME }, OPS.sha(), { k: T.checksum.yourHash, v: short(state.mine, 14) }]);
        panel.innerHTML = `${label(T.checksum.hashYourCopy)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal"><div><span class="lab">${T.checksum.yours}</span><span class="val">${state.mine}</span></div></div>`,
        );
      },
    },
    {
      pending: T.checksum.fetching,
      caption: () => (state.match ? T.checksum.same : T.checksum.different),
      button: T.checksum.startOver,
      async enter(ctx) {
        light("publish");
        flow.active("site");
        state.published = await ctx.run(sha256Hex(fileText(false)));
        state.match = state.published === state.mine;
        panel.innerHTML = `${label(T.checksum.publishedOn, ` <b>SHA256SUMS</b>`)}<p class="mono" style="margin:0;word-break:break-all">${state.published}  ${FILE_NAME}</p>`;
        await flow.move(ctx, "site", "you", `sha256 ${state.published.slice(0, 8)}…`, "token");
        flow.active("you");
        light(["compare", state.match ? "ok" : "bad"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal" style="margin-top:16px">
            <div><span class="lab">${T.checksum.published}</span><span class="val">${state.published}</span></div>
            <div><span class="lab">${T.checksum.yours}</span><span class="val${state.match ? "" : " bad"}">${state.mine}</span></div>
          </div>`,
        );
        await ctx.wait(700);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="check-row ${state.match ? "ok" : "bad"} reveal">${svg(state.match ? "check" : "x")}${state.match ? T.checksum.matches : T.checksum.mismatch}</div>
          <p class="note reveal" style="--d:400ms">${svg("lock")}${T.checksum.httpsNote}</p>`,
        );
      },
    },
  ];
  const r = runner(root, steps);
  r.go(0);
}

/* ---------- 04 Can't reverse, only guess ---------- */
{
  const root = byId("flow-crack");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const ANA = LEAKED[0];
  const state = { guess: "", leaked: "", ok: false };
  const light = (tag: string | string[] | null) => lightCode("crack", tag);
  const form = () => panel.querySelector("form");

  let r: Runner;
  const steps: Step[] = [
    {
      caption: T.crack.guessHer,
      button: T.crack.hashGuess,
      validate: () => form()!.reportValidity(),
      async enter(ctx) {
        light(null);
        flow.active("db");
        state.leaked = await ctx.run(sha256Hex(ANA.password));
        panel.innerHTML = `${label(T.crack.leakedRow, ` <b>users</b>`)}<pre class="json">${jsonHtml({ user: ANA.user, sha256: state.leaked })}</pre>
          <form novalidate style="margin-top:16px"><ui-field class="field"><ui-field-label>${T.crack.yourGuess}</ui-field-label><ui-input><input ${FIELD_ATTRS} name="guess" type="text" value="${esc(state.guess)}" placeholder="${T.crack.guessPlaceholder}" maxlength="32" required /></ui-input></ui-field></form>`;
        const f = form()!;
        const input = f.querySelector("input")!;
        input.addEventListener("input", () => (state.guess = input.value));
        f.addEventListener("submit", (e) => {
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: T.crack.hashingGuess,
      caption: () => (state.ok ? T.crack.gotIt : T.crack.noHint),
      button: T.crack.tryList,
      async enter(ctx) {
        light("guess");
        flow.active("attacker");
        const mine = await ctx.run(sha256Hex(state.guess));
        state.ok = mine === state.leaked;
        const p = pipe([{ k: T.crack.guess, v: esc(state.guess) }, OPS.sha(), { k: T.crack.hash, v: short(mine, 14) }]);
        panel.innerHTML = `${label(T.crack.hashTheGuess)}${p.html}`;
        await ctx.wait(p.end);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">${T.crack.leaked}</span><span class="val">${state.leaked}</span></div>
            <div><span class="lab">${T.crack.guess}</span><span class="val${state.ok ? "" : " bad"}">${mine}</span></div>
          </div>`,
        );
        await ctx.wait(600);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ${state.ok ? "ok" : "bad"} reveal">${svg(state.ok ? "check" : "x")}${state.ok ? T.crack.match : T.crack.noMatchBackwards}</div>`);
      },
    },
    {
      pending: T.crack.trying,
      caption: T.crack.fall,
      button: T.crack.crackAll,
      async enter(ctx) {
        light("list");
        flow.active("attacker");
        const hashes = await ctx.run(Promise.all(WORDS.map((w) => sha256Hex(w))));
        panel.innerHTML = `${label(T.crack.wordList, ` <b>${T.crack.common(WORDS.length)}</b>`)}<div class="guesses"></div>`;
        const list = panel.querySelector<HTMLElement>(".guesses")!;
        for (let i = 0; i < WORDS.length; i++) {
          const hit = hashes[i] === state.leaked;
          list.insertAdjacentHTML(
            "beforeend",
            `<div class="guess reveal${hit ? " hit" : ""}"><span class="w">${esc(WORDS[i])}</span><span class="h">${short(hashes[i], 16)}</span>${svg(hit ? "check" : "x")}</div>`,
          );
          await ctx.wait(hit ? 500 : 380);
          if (hit) break;
        }
        panel.insertAdjacentHTML("beforeend", `<div class="check-row ok reveal">${svg("check")}${T.crack.anasPassword(esc(ANA.password))}</div>`);
      },
    },
    {
      pending: T.crack.building,
      caption: T.crack.hashOnce,
      button: T.crack.addSalt,
      async enter(ctx) {
        light("table");
        flow.active(["db", "attacker"]);
        const table = new Map((await ctx.run(Promise.all(WORDS.map(async (w) => [await sha256Hex(w), w] as const)))));
        const rows = await ctx.run(Promise.all(LEAKED.map(async (u) => ({ user: u.user, hash: await sha256Hex(u.password) }))));
        panel.innerHTML = `${label(T.crack.everyUser)}<p class="mono" style="margin:0;color:var(--muted)">${T.crack.hashesLeaked(LEAKED.length)}</p>`;
        await flow.move(ctx, "db", "attacker", T.crack.hashes(LEAKED.length), "token");
        flow.active("attacker");
        const p = pipe([{ k: T.crack.wordListKey, v: T.crack.words(WORDS.length) }, OPS.sha(900), { k: T.crack.table, v: T.crack.hashToWord }]);
        panel.innerHTML = `${label(T.crack.buildOnce)}${p.html}<div class="crack"></div>`;
        await ctx.wait(p.end);
        const crack = panel.querySelector<HTMLElement>(".crack")!;
        crack.innerHTML = rows
          .map((u, i) => {
            const found = table.get(u.hash);
            return `<div class="reveal${found ? " hit" : ""}" style="--d:${i * 250}ms"><span class="u">${u.user}</span><span class="h">${short(u.hash, 16)}</span><span class="res">${svg(found ? "check" : "x")}${found ? esc(found) : T.crack.notInList}</span></div>`;
          })
          .join("");
        await ctx.wait(rows.length * 250 + 500);
        panel.insertAdjacentHTML("beforeend", `<div class="check-row bad reveal">${svg("warning")}${T.crack.sameHash}</div>`);
      },
    },
    {
      pending: T.crack.salting,
      caption: T.crack.saltCaption,
      button: T.crack.startOver,
      async enter(ctx) {
        light("salt");
        flow.active(["db", "attacker"]);
        const table = new Set(await ctx.run(Promise.all(WORDS.map((w) => sha256Hex(w)))));
        const rows = await ctx.run(
          Promise.all(
            LEAKED.map(async (u) => {
              const salt = randomHex(4);
              return { user: u.user, salt, hash: await sha256Hex(salt + u.password) };
            }),
          ),
        );
        panel.innerHTML = `${label(T.crack.everySalted)}<p class="mono" style="margin:0;color:var(--muted)">${T.crack.saltsLeaked(LEAKED.length)}</p>`;
        await flow.move(ctx, "db", "attacker", "salt + hash", "token");
        flow.active("attacker");
        panel.innerHTML = `${label(T.crack.lookUp, ` <b>sha256(salt + password)</b>`)}<div class="crack salted">${rows
          .map(
            (u, i) =>
              `<div class="reveal" style="--d:${i * 250}ms"><span class="u">${u.user}</span><span class="h"><span class="salt">${u.salt}</span> ${short(u.hash, 12)}</span><span class="res">${svg(table.has(u.hash) ? "check" : "x")}${table.has(u.hash) ? T.crack.found : T.crack.noMatch}</span></div>`,
          )
          .join("")}</div>`;
        await ctx.wait(rows.length * 250 + 500);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="check-row ok reveal">${svg("check")}${T.crack.shareNotHash}</div>
          <p class="note reveal" style="--d:400ms">${svg("warning")}${T.crack.oneUser}</p>`,
        );
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
