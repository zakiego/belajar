// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { LazyLoadingCopy } from "./copy";

export const samples = (c: LazyLoadingCopy["code"]) => {

const html = `<img src="photo-1.jpg">                              //#eager
<img src="photo-2.jpg">                              //#eager

<!-- ${c.hasWidth} -->
<img src="photo-3.jpg" loading="lazy"                //#lazy,scroll
     width="800" height="600">                       //#lazy,scroll`;

const browser = `// ${c.browserDoes}
for (const img of document.images) {
  if (img.loading !== "lazy") fetch(img.src);        //#eager
  else whenNearViewport(img, () => fetch(img.src));  //#lazy,scroll
}`;

const observer = `const io = new IntersectionObserver((entries) => { //#observe
  for (const e of entries) {
    if (!e.isIntersecting) continue;                 //#hit
    e.target.src = e.target.dataset.src; // ${c.loadWhenSeen} //#hit
    io.unobserve(e.target); // ${c.stopWatching}       //#hit
  }
}, {
  root: scroller,                                    //#observe
  rootMargin: \`0px 0px \${margin}px 0px\`, // ${c.margin} //#margin
});
document.querySelectorAll("img[data-src]")
  .forEach((img) => io.observe(img));                //#observe`;

const imports = `// ${c.staticImport}
import { renderChart } from "./chart.js";            //#static

// ${c.lazyImport}
button.onclick = async () => {
  const { renderChart } = await import("./chart.js"); //#lazy
  renderChart(data);                                 //#lazy
};`;

  return { html, browser, observer, imports };
};
