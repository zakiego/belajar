import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/slider";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Ctx, type Runner, type Step } from "../../kit/runner";
import { esc, label, reducedMotion } from "../../kit/util";
import { copy } from "./copy";
import { hex, newKeys, open, privateFromRaw, rawPrivate, rawPublic, seal, sessionKey, sharedSecret, type Bytes } from "./tap";

const T = pick(copy);

const byId = (id: string) => document.getElementById(id)!;
const row = (ok: boolean, text: string, d = 0) => `<div class="check-row ${ok ? "ok" : "bad"} reveal" style="--d:${d}ms">${svg(ok ? "check" : "x")}${text}</div>`;

/* ---------- 01 Record it now, read it later ---------- */
{
  const root = byId("hn-flow");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const scene = root.querySelector<HTMLElement>("[data-scene]")!;
  const clamp = scene.querySelector<HTMLElement>("[data-clamp]")!;
  const drop = scene.querySelector<HTMLElement>("[data-drop]")!;
  const vault = scene.querySelector<HTMLElement>("[data-vault]")!;
  const year = scene.querySelector<HTMLElement>("[data-year]")!;
  const cells = [...scene.querySelectorAll<HTMLElement>("[data-cells] i")];
  const H = T.flow;
  // The middle cell of the top row sits straight under the tap, so your copy drops in a line.
  const MINE = 4;
  const NOW = new Date().getFullYear();
  const LATER = 12;
  const empty = new Uint8Array() as Bytes;
  // tape is everything the tap could copy off the wire. stolen is what the break hands over later.
  const state = { message: "", tape: { yourKey: empty, serverKey: empty, iv: empty, ciphertext: empty }, secret: empty, stolen: empty };
  const light = (tag: string | null) => {
    lightCode("hn-you", tag);
    lightCode("hn-tap", tag);
  };
  const input = () => panel.querySelector("input");

  // The dashed line runs from the clamp on the wire down to the archive's top edge.
  const layout = () => {
    const top = clamp.offsetTop + clamp.offsetHeight;
    drop.style.top = `${top}px`;
    drop.style.height = `${Math.max(0, vault.offsetTop - top)}px`;
  };
  layout();
  new ResizeObserver(layout).observe(scene);

  type Point = { x: number; y: number; w: number };
  const box = (el: Element): Point => {
    const r = el.getBoundingClientRect();
    const s = scene.getBoundingClientRect();
    return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top, w: r.width };
  };
  const tile = (n: string) => box(flow.node(n).querySelector(".node-tile")!);
  // Where the tap's copy waits: halfway down the dashed line.
  const rest = (): Point => {
    const c = box(clamp);
    return { ...c, y: (c.y + vault.offsetTop) / 2 };
  };
  const at = (p: Point, scale = 1) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${scale})`;
  const chip = (cls: string, text: string, p?: Point) => {
    const el = document.createElement("span");
    el.className = `packet hn-chip ${cls}`;
    el.innerHTML = `${svg("lock")}${text}`;
    if (p) {
      el.style.transform = at(p);
      el.style.opacity = "1";
    }
    scene.append(el);
    return el;
  };
  const glide = "cubic-bezier(0.37, 0, 0.63, 1)";
  const out = "cubic-bezier(0.23, 1, 0.32, 1)";

  // Your own text turns into hex, or back, one character at a time from the left.
  async function scramble(ctx: Ctx, el: HTMLElement, to: string, ms = 900) {
    const from = el.textContent ?? "";
    if (!reducedMotion()) {
      const len = Math.max(from.length, to.length);
      const frames = Math.round(ms / 40);
      for (let f = 1; f <= frames; f++) {
        await ctx.wait(40);
        const edge = (f / frames) * (len + 4);
        let s = "";
        for (let k = 0; k < len; k++) s += k < edge - 4 ? (to[k] ?? "") : k < edge ? "0123456789abcdef"[(Math.random() * 16) | 0] : (from[k] ?? "");
        el.textContent = s;
      }
    }
    el.textContent = to;
  }

  const line = (name: string, lab: string, val: string, cls = "", d?: number) =>
    `<div data-row="${name}"${d === undefined ? "" : ` class="reveal" style="--d:${d}ms"`}><span class="lab ${cls}">${lab}</span><span class="val ${cls}">${val}</span></div>`;
  const row$ = (name: string) => {
    const el = panel.querySelector<HTMLElement>(`[data-row="${name}"]`)!;
    return { lab: el.querySelector<HTMLElement>(".lab")!, val: el.querySelector<HTMLElement>(".val")! };
  };
  const ct = () => hex(state.tape.ciphertext, 10);
  // The tap's copy of the recording, as it looks before and after the break.
  const record = (broken: boolean) => `${label(H.tapLabel)}<div class="compare" style="margin-top:0">
      ${broken ? line("key", H.yourPrivate, hex(state.stolen, 10), "bad") : line("key", H.yourKey, hex(state.tape.yourKey, 10))}
      ${line("server", H.serverKey, hex(state.tape.serverKey, 10))}
      ${line("msg", H.ciphertext, ct(), "hn-noise")}
    </div>`;

  // Each step starts from where the one before it ended, so Back lands on a whole picture.
  function setScene(i: number) {
    const later = i >= 4;
    scene.querySelectorAll(".hn-chip").forEach((el) => el.remove());
    scene.classList.toggle("later", later);
    scene.classList.toggle("broken", later);
    year.textContent = String(later ? NOW + LATER : NOW);
    for (const n of ["you", "server"]) flow.node(n).toggleAttribute("data-dim", later);
    cells.forEach((c, k) => {
      c.className = i < 3 ? "" : k === MINE ? `on mine${later ? " hit" : ""}` : "on";
      c.style.removeProperty("--d");
    });
    if (i === 2) chip("hn-copy", H.ciphertext, rest());
  }

  let r: Runner;
  const steps: Step[] = [
    {
      caption: H.start,
      button: H.send,
      validate() {
        const el = input()!;
        el.setCustomValidity(state.message.trim() ? "" : H.needText);
        return el.reportValidity();
      },
      enter() {
        light(null);
        flow.active("you");
        panel.innerHTML = `${label(H.yourLaptop)}
          <ui-field class="field"><ui-field-label>${H.message}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" type="text" value="${esc(state.message)}" placeholder="${H.placeholder}" maxlength="40" autocomplete="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => {
          state.message = el.value;
          el.setCustomValidity("");
        });
        el.addEventListener("keydown", (ev) => {
          if (ev.key !== "Enter") return;
          ev.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: H.sending,
      caption: H.sent,
      button: H.keep,
      async enter(ctx) {
        light("send");
        flow.active("you");
        const text = state.message.trim();
        const [mine, theirs] = await ctx.run(Promise.all([newKeys(), newKeys()]));
        const yourKey = await ctx.run(rawPublic(mine.publicKey));
        const serverKey = await ctx.run(rawPublic(theirs.publicKey));
        state.secret = await ctx.run(sharedSecret(mine.privateKey, serverKey));
        const sealed = await ctx.run(sessionKey(state.secret).then((key) => seal(key, text)));
        state.tape = { yourKey, serverKey, ...sealed };
        state.stolen = await ctx.run(rawPrivate(mine.privateKey));

        // The keys agree first, then your words scramble into ciphertext in place.
        panel.innerHTML = `${label(H.onWire)}<div class="compare" style="margin-top:0">
            ${line("key", H.yourKey, hex(yourKey, 10), "", 0)}
            ${line("server", H.serverKey, hex(serverKey, 10), "", 150)}
            ${line("msg", H.yourMessage, esc(text))}
          </div>`;
        await ctx.wait(700);
        const msg = row$("msg");
        msg.lab.textContent = H.ciphertext;
        msg.val.classList.add("hn-noise");
        await scramble(ctx, msg.val, ct());
        await ctx.wait(250);

        // The packet rides the wire. At the clamp a copy peels off and the original carries on.
        const a = tile("you");
        const c = box(clamp);
        const b = tile("server");
        const pkt = chip("", H.ciphertext);
        await ctx.animate(pkt, [{ transform: at(a), opacity: 0 }, { transform: at(a), opacity: 1, offset: 0.12 }, { transform: at(c), opacity: 1 }], { duration: 1300, easing: glide, fill: "forwards" });
        clamp.animate([{ transform: "scale(1)" }, { transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: reducedMotion() ? 1 : 420, easing: out });
        const copy = chip("hn-copy", H.ciphertext);
        await Promise.all([
          ctx.animate(pkt, [{ transform: at(c), opacity: 1 }, { transform: at(b), opacity: 1, offset: 0.88 }, { transform: at(b), opacity: 0 }], { duration: 1300, easing: glide, fill: "forwards" }),
          ctx.animate(copy, [{ transform: at(c, 0.9), opacity: 0 }, { transform: at(rest()), opacity: 1 }], { duration: 800, delay: 120, easing: out, fill: "forwards" }),
        ]);
        pkt.remove();
        flow.active("server");
        // The server's own half of the exchange, so the message it reads is really decrypted.
        const theirKey = await ctx.run(sharedSecret(theirs.privateKey, yourKey).then(sessionKey));
        const read = await ctx.run(open(theirKey, sealed.iv, sealed.ciphertext));
        panel.insertAdjacentHTML("beforeend", row(read === text, H.serverReads));
      },
    },
    {
      pending: H.storing,
      caption: H.stored,
      button: H.skip,
      async enter(ctx) {
        light("store");
        flow.active(null);
        panel.innerHTML = record(false);
        // Your copy shrinks into its slot, then everyone else's traffic piles in around it.
        const copy = scene.querySelector<HTMLElement>(".hn-chip.hn-copy")!;
        const slot = box(cells[MINE]);
        const s = slot.w / copy.offsetWidth;
        await ctx.animate(copy, [{ transform: at(rest()), opacity: 1 }, { transform: at(slot, s), opacity: 1, offset: 0.85 }, { transform: at(slot, s), opacity: 0 }], { duration: 800, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" });
        copy.remove();
        cells[MINE].className = "on mine pop";
        await ctx.wait(450);
        const others = cells.filter((_, k) => k !== MINE).sort(() => Math.random() - 0.5);
        others.forEach((c, k) => {
          c.style.setProperty("--d", `${k * 45}ms`);
          c.className = "on pop";
        });
        await ctx.wait(others.length * 45 + 300);
        panel.insertAdjacentHTML("beforeend", row(true, H.noKey) + row(false, H.everyone, 320) + row(false, H.cheap, 640));
      },
    },
    {
      pending: H.passing,
      caption: H.broken,
      button: H.open,
      async enter(ctx) {
        light("break");
        flow.active(null);
        panel.innerHTML = record(false);
        // Years tick by. Both ends go quiet: the connection ended and the keys were deleted.
        for (let k = 1; k <= LATER && !reducedMotion(); k++) {
          await ctx.wait(k < LATER - 3 ? 110 : 110 + (k - LATER + 4) * 70);
          year.textContent = String(NOW + k);
          if (k === 2) {
            for (const n of ["you", "server"]) flow.node(n).toggleAttribute("data-dim", true);
            scene.classList.add("later");
          }
        }
        year.textContent = String(NOW + LATER);
        for (const n of ["you", "server"]) flow.node(n).toggleAttribute("data-dim", true);
        scene.classList.add("later");
        await ctx.wait(350);
        // The break: your public key in the recording gives up its private key.
        scene.classList.add("broken");
        cells[MINE].classList.add("hit");
        const key = row$("key");
        key.lab.textContent = H.yourPrivate;
        key.lab.classList.add("bad");
        key.val.classList.add("bad");
        await scramble(ctx, key.val, hex(state.stolen, 10));
        panel.insertAdjacentHTML("beforeend", `<p class="note hn-note reveal">${svg("warning")}${H.handed}</p>`);
      },
    },
    {
      pending: H.opening,
      caption: H.opened,
      button: H.startOver,
      async enter(ctx) {
        light("open");
        flow.active(null);
        panel.innerHTML = record(true);
        // Your recording lifts back out of the archive.
        const slot = box(cells[MINE]);
        const lifted = chip("bad", H.recording);
        const s = slot.w / lifted.offsetWidth;
        await ctx.animate(lifted, [{ transform: at(slot, s), opacity: 0 }, { transform: at(slot, s), opacity: 1, offset: 0.15 }, { transform: at(rest()), opacity: 1 }], { duration: 800, easing: out, fill: "forwards" });
        // Only the tape and the 32 recovered bytes go in. Nothing from your laptop is reused.
        const stolen = await ctx.run(privateFromRaw(state.stolen));
        const secret = await ctx.run(sharedSecret(stolen, state.tape.serverKey));
        const plain = await ctx.run(sessionKey(secret).then((key) => open(key, state.tape.iv, state.tape.ciphertext)));
        panel.querySelector('[data-row="server"]')!.insertAdjacentHTML("afterend", line("secret", H.secret, hex(secret, 10), "bad", 0));
        await ctx.wait(700);
        const msg = row$("msg");
        msg.lab.textContent = H.yourMessage;
        msg.lab.classList.add("bad");
        msg.val.classList.replace("hn-noise", "bad");
        await scramble(ctx, msg.val, plain, 1100);
        panel.insertAdjacentHTML("beforeend", row(false, H.deleted) + row(false, H.closed, 320) + row(true, H.only, 640));
      },
    },
  ];
  r = runner(root, steps, { scene: setScene });
  r.go(0);
}

/* ---------- 02 Is it already too late? ---------- */
{
  const track = byId("hn-track");
  const status = byId("hn-status");
  const W = T.window;
  const SPAN = 40;
  const years = { secret: 0, move: 0, brk: 0 };

  function paint() {
    const { secret, move, brk } = years;
    const expires = move + secret;
    const gap = Math.max(0, expires - brk);
    const pct = (n: number) => String((n / SPAN) * 100);
    track.style.setProperty("--move", String(move / SPAN));
    track.style.setProperty("--secret-from", pct(move));
    track.style.setProperty("--secret", String(secret / SPAN));
    track.style.setProperty("--gap-from", pct(expires - gap));
    track.style.setProperty("--gap", String(gap / SPAN));
    track.style.setProperty("--break", pct(brk));
    for (const k of ["secret", "move", "brk"] as const) byId(`hn-${k}-value`).textContent = W.years(years[k]);

    const set = (cls: string, html: string) => {
      status.className = `status ${cls}`;
      status.innerHTML = html;
    };
    if (!secret && !move && !brk) {
      set("", W.empty);
      lightCode("hn-rule", null);
    } else if (!secret) {
      set("", W.noSecret);
      lightCode("hn-rule", "sent");
    } else if (gap) {
      set("bad", `${svg("x")}${W.exposed(W.years(gap))}`);
      lightCode("hn-rule", ["expires", "exposed"]);
    } else {
      set("ok", `${svg("check")}${W.safe}`);
      lightCode("hn-rule", ["expires", "safe"]);
    }
  }

  for (const k of ["secret", "move", "brk"] as const) {
    byId(`hn-${k}`).addEventListener("valuechange", (e) => {
      years[k] = Number((e as CustomEvent<{ value: number }>).detail.value);
      paint();
    });
  }
  paint();
}
