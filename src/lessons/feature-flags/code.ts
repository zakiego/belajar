// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { FeatureFlagsCopy } from "./copy";

export const samples = (c: FeatureFlagsCopy["code"]) => {

const checkout = `// ${c.bothShip}
app.get("/checkout", (req, res) => {
  if (flags.isOn("new-checkout", req.user)) {  //#eval
    return res.render("checkout-v2");          //#new
  }
  res.render("checkout");                      //#old
});`;

const config = `// ${c.liveEdit}
flags["new-checkout"] = {
  enabled: true, // ${c.killSwitch}       //#kill
  groups: ["staff"],                       //#staff
  rollout: 50, // ${c.percent}           //#rollout
};`;

const evaluate = `function isOn(key, user) {
  const flag = flags[key];
  if (!flag.enabled) return false; // ${c.killSwitch}    //#kill
  if (flag.groups.includes(user.group)) return true;     //#group
  const bucket = murmur3(\`\${key}:\${user.id}\`) % 100;    //#bucket
  return bucket < flag.rollout;                          //#rollout
}`;

const why = `// ${c.randomFlips}
const on = Math.random() * 100 < flag.rollout;

// ${c.hashSticks}
const on = murmur3(\`\${key}:\${user.id}\`) % 100 < flag.rollout; //#hash`;

  return { checkout, config, evaluate, why };
};
