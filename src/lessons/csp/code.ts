// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CspCopy } from "./copy";

export const samples = (c: CspCopy["code"]) => {

const server = `app.get("/post/:id", (req, res) => {
  const nonce = crypto.randomBytes(16).toString("base64"); //#nonce
  res.set("Content-Security-Policy",                       //#header
    \`script-src 'self' 'nonce-\${nonce}'; report-to csp\`);  //#header
  res.set("Reporting-Endpoints", 'csp="/csp-report"');     //#header,report
  res.render("post", { nonce, comments });                 //#header
});

app.post("/csp-report", (req, res) => log(req.body));      //#report`;

const page = `<script src="/app.js"></script>                    //#run
<script nonce="{{nonce}}">initComments()</script>   //#run

<!-- ${c.stored} -->
<script>steal()</script>                           //#block
<img src="x" onerror="steal()">                    //#block
<script src="https://evil.test/x.js"></script>     //#block`;

const engine = `function allowed(script, policy) {
  const list = policy["script-src"]                //#fallback
    ?? policy["default-src"];                      //#fallback
  if (!list) return true;                          //#none
  if (script.nonce &&                              //#nonce
      list.includes(\`'nonce-\${script.nonce}'\`))   //#nonce
    return true;                                   //#nonce
  if (script.src)                                  //#src
    return list.some((s) => matches(s, script.src)); //#src
  // ${c.ignored}
  if (list.some(isNonceOrHash)) return false;      //#ignored
  return list.includes("'unsafe-inline'");         //#inline
}`;

const nonce = `app.get("/post/:id", (req, res) => {
  const nonce = crypto.randomBytes(16)             //#fresh
    .toString("base64");                           //#fresh
  // const nonce = "r4nd0m"; // ${c.reuse}  //#fixed
  res.set("Content-Security-Policy",               //#fresh,fixed
    \`script-src 'nonce-\${nonce}'\`);               //#fresh,fixed
  res.render("post", { nonce });                   //#fresh,fixed
});`;

  return { server, page, engine, nonce };
};
