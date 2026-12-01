import { svg } from "./icons";
import { reducedMotion } from "./util";

export const CANCEL = Symbol("cancel");

export type Ctx = {
  check(): void;
  wait(ms: number): Promise<void>;
  run<T>(promise: Promise<T>): Promise<T>;
  animate(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Promise<void>;
};

type Text = string | (() => string);

export type Step = {
  caption: Text;
  pending?: Text;
  button: Text;
  validate?: () => boolean;
  enter?: (ctx: Ctx) => void | Promise<void>;
};

export type Runner = { go(to: number): Promise<void>; advance(): void; readonly index: number };

// Drives a StepStage: Next plays a step, Back replays the one before. Pressing either
// mid-animation cancels the running step, so every await inside a step goes through ctx.
export function runner(root: HTMLElement, steps: Step[], { scene }: { scene?: (i: number) => void } = {}): Runner {
  const caption = root.querySelector<HTMLElement>("[data-caption]")!;
  const stepEl = root.querySelector<HTMLElement>("[data-step]")!;
  const nextWrap = root.querySelector<HTMLElement>("[data-next-wrap]")!;
  const next = nextWrap.querySelector("button")!;
  const backWrap = root.querySelector<HTMLElement>("[data-back-wrap]")!;
  const progress = root.querySelector<HTMLElement>("[data-progress]")!;
  progress.innerHTML = steps.map(() => "<i></i>").join("");
  const cancels = new Set<() => void>();
  const pad = (n: number) => String(n).padStart(2, "0");
  const text = (v: Text) => (typeof v === "function" ? v() : v);
  let i = 0;
  let gen = 0;
  let busy = false;

  function makeCtx(g: number): Ctx {
    const check = () => {
      if (g !== gen) throw CANCEL;
    };
    const track = (fn: () => void) => {
      cancels.add(fn);
      return () => cancels.delete(fn);
    };
    return {
      check,
      async wait(ms) {
        check();
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(() => {
            untrack();
            resolve();
          }, reducedMotion() ? Math.min(ms, 60) : ms);
          const untrack = track(() => {
            clearTimeout(t);
            reject(CANCEL);
          });
        });
      },
      async run(promise) {
        const value = await promise;
        check();
        return value;
      },
      async animate(el, frames, opts) {
        check();
        const a = el.animate(frames, reducedMotion() ? { ...opts, duration: 1 } : opts);
        const untrack = track(() => a.cancel());
        try {
          await a.finished;
        } catch {
          throw CANCEL;
        } finally {
          untrack();
        }
        check();
      },
    };
  }

  function setLabel() {
    next.innerHTML = text(steps[i].button) + (i === steps.length - 1 ? "" : " " + svg("arrow"));
  }

  async function go(to: number) {
    const g = ++gen;
    cancels.forEach((fn) => fn());
    cancels.clear();
    i = to;
    const s = steps[i];
    scene?.(i);
    stepEl.textContent = `${pad(i + 1)}/${pad(steps.length)}`;
    [...progress.children].forEach((bar, n) => bar.classList.toggle("on", n <= i));
    backWrap.hidden = i === 0;
    caption.textContent = text(s.pending ?? s.caption);
    setLabel();
    busy = true;
    nextWrap.toggleAttribute("disabled", true);
    try {
      await s.enter?.(makeCtx(g));
    } catch (e) {
      if (e === CANCEL) return;
      console.error(e);
    }
    if (g !== gen) return;
    caption.textContent = text(s.caption);
    setLabel();
    busy = false;
    nextWrap.toggleAttribute("disabled", false);
  }

  function advance() {
    if (busy) return;
    const s = steps[i];
    if (s.validate && !s.validate()) return;
    go(i === steps.length - 1 ? 0 : i + 1);
  }

  nextWrap.addEventListener("action", advance);
  backWrap.addEventListener("action", () => go(Math.max(0, i - 1)));
  return {
    go,
    advance,
    get index() {
      return i;
    },
  };
}
