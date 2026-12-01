// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CircuitBreakersCopy } from "./copy";

export const samples = (c: CircuitBreakersCopy["code"]) => {

const breaker = `async function call(fn) {
  if (state === "open") {                                  //#fast,cooldown
    if (now() - openedAt < COOLDOWN) throw new OpenError(); // ${c.failFast} //#fast
    state = "half-open"; // ${c.oneTrial}       //#cooldown,trial
  }
  try {
    const res = await withTimeout(fn(), 2000);             //#pass,fail,trial
    state = "closed"; failures = 0; // ${c.reset} //#pass,trial
    return res;                                            //#pass,trial
  } catch (err) {
    failures += 1;                                         //#fail
    if (state === "half-open" || failures >= THRESHOLD) {  //#fail,trip
      state = "open"; openedAt = now(); // ${c.trip}   //#trip
    }
    throw err;                                             //#fail
  }
}`;

const page = `const recs = await call(() => fetchRecommendations(user)) //#pass,fail,trial
  .catch(() => popularItems()); // ${c.fallback}  //#fast,fail`;

const outage = `// ${c.waitsOut}
const recs = await withTimeout(fetchRecs(user), TIMEOUT)  //#off
  .catch(() => popularItems());                          //#off

// ${c.answersAtOnce}
const recs = await breaker.call(() => fetchRecs(user))   //#on
  .catch(() => popularItems());                          //#on`;

  return { breaker, page, outage };
};
