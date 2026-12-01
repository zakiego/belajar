// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { SsrCopy } from "./copy";

export const samples = (c: SsrCopy["code"]) => {

const client = `// ${c.shellOnly}                                //#shell
import { render } from "./product.js";               //#js
const res = await fetch("/api/product/42");          //#fetch
const product = await res.json();                    //#fetch
root.innerHTML = render(product);                    //#done`;

const server = `// ${c.everyRequest}
app.get("/product/:id", async (req, res) => {        //#ssr
  const product = await db.product(req.params.id);   //#ssr
  res.send(page(render(product)));                   //#send
});

// ${c.atBuild}
for (const p of await db.products()) {               //#ssg
  write(\`dist/product/\${p.id}.html\`, page(render(p))); //#ssg
}`;

const modes = `// CSR
res.send('<div id="root"></div><script src="/app.js">'); //#csr
// SSR
const product = await db.product(42); // ${c.perVisit} //#ssr
res.send(page(render(product)));                     //#ssr
// SSG
cdn.serve("dist/product/42.html");                   //#ssg`;

const fresh = `// SSR
app.get("/product/42", async (req, res) => {         //#ssr
  res.send(render(await db.price(42)));              //#ssr
});
// SSG
write("dist/product/42.html", render(await db.price(42))); //#ssg,isr
// ${c.revalidate}
res.set("Cache-Control",                             //#isr
  "s-maxage=600, stale-while-revalidate");           //#isr`;

  return { client, server, modes, fresh };
};
