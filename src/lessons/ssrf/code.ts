// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { SsrfCopy } from "./copy";

export const samples = (c: SsrfCopy["code"]) => {

const preview = `app.post("/preview", async (req, res) => {
  const url = req.body.url;                         //#paste
  const page = await fetch(url); // ${c.anyUrl}  //#fetch
  const html = await page.text();                   //#reply
  res.json({                                        //#card
    title: titleOf(html),                           //#card
    text: html.slice(0, 300),                       //#card
  });                                               //#card
});`;

const imds = `// ${c.noAuth}
GET http://169.254.169.254/latest/meta-data/        //#imds
    iam/security-credentials/app-role               //#imds
200 { "AccessKeyId": "ASIA…",                       //#keys
      "SecretAccessKey": "…", "Token": "…" }        //#keys`;

const guard = `// ${c.blocklist}
if (input.includes("169.254.169.254")) throw blocked;  //#blocklist

// ${c.ranges}
const ip = await dns.lookup(url.hostname);             //#ranges
if (isPrivate(ip)) throw blocked;                      //#ranges
const res = await fetchAt(ip, url, { redirect: "manual" }); //#ranges,fetch
// ${c.hops}
if (res.status >= 300 && res.status < 400) recheck(res.headers.location); //#hop

// ${c.allowlist}
if (url.protocol !== "https:" ||                       //#allowlist
    !["news.test", "blog.test"].includes(url.hostname)) //#allowlist
  throw blocked;                                       //#allowlist`;

  return { preview, imds, guard };
};
