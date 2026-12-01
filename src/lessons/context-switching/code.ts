// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ContextSwitchingCopy } from "./copy";

export const samples = (c: ContextSwitchingCopy["code"]) => {

const tasks = `// ${c.editor}
n = read(fd, buf, 4096);  // ${c.blocksHere} //#block,wake

// ${c.compiler}
for (;;) parse(next_token());                //#run,cold,tick`;

const sched = `void schedule(void) {
  struct task *prev = current;
  if (prev->state != TASK_RUNNING)           //#block
    prev->nvcsw++;     // ${c.blocked} //#block
  else                                       //#tick
    prev->nivcsw++;    // ${c.stillRunnable} //#tick
  struct task *next = pick_next_task(rq);   // ${c.fairest} //#pick
  if (next->mm != prev->mm)                  //#mm
    switch_mm(prev->mm, next->mm);  // ${c.loadCr3} //#mm
  switch_to(prev, next);  // ${c.saveLoad} //#save,load
}

// ${c.timerTick}
if (curr->ran >= curr->slice) resched_curr(rq); //#tick

// ${c.diskIrq}
wake_up_process(editor);  // ${c.backInQueue} //#wake`;

const round = `// ${c.oneRound}
const round = n * (slice + cost);              //#round

// ${c.shareLost}
const lost = cost / (slice + cost);            //#lost

// ${c.worstWait}
const wait = (n - 1) * slice + n * cost;       //#wait`;

const kind = `void context_switch(struct task *prev, struct task *next) {
  if (next->mm != prev->mm) {                  //#process
    // ${c.pcid} //#pcid
    switch_mm(prev->mm, next->mm);             //#process
  }
  // ${c.threads} //#thread
  switch_to(prev, next);                       //#regs
}`;

  return { tasks, sched, round, kind };
};
