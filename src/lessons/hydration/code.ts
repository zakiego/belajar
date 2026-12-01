// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { HydrationCopy } from "./copy";

export const samples = (c: HydrationCopy["code"]) => {

const server = `// ${c.serverHtml}
const html = renderToString(<Product />);            //#html
res.send(page(html, '<script src="/app.js">'));      //#html,js`;

const client = `import { hydrateRoot } from "react-dom/client";     //#js
// ${c.sameTree}
hydrateRoot(root, <Product />);                      //#hydrate,mismatch

function Product() {
  const [n, setN] = useState(0);
  return (
    <>
      <p>{new Date().toLocaleTimeString()}</p> {/* ${c.differs} */} //#mismatch
      <button onClick={() => setN(n + 1)}>         //#hydrate
        Add to cart · {n}
      </button>
    </>
  );
}`;

const load = `<!-- ${c.paintsFirst} -->
<button>Add to cart · 0</button>                     //#waiting,download,run
<script src="/app.js" defer></script>                //#download

// app.js
hydrateRoot(root, <Product />);                      //#run,ready`;

const islands = `---
import Gallery from "./Gallery.jsx";
import Cart from "./Cart.jsx";
---
<Header />                   <!-- ${c.noJs} -->      //#static
<Description />                                      //#static
<Gallery client:visible />   <!-- ${c.whenSeen} -->  //#island
<Cart client:load />         <!-- ${c.loadNow} -->   //#island`;

const full = `// ${c.wholePage}
hydrateRoot(document, <ProductPage />);              //#full`;

  return { server, client, load, islands, full };
};
