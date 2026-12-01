// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { BrowserRenderingCopy } from "./copy";

export const samples = (c: BrowserRenderingCopy["code"]) => {

const pipeline = `const dom = parseHTML(html);                //#dom
const cssom = parseCSS(css);                //#cssom
const tree = renderTree(dom, cssom); // ${c.skipsHidden} //#tree
const boxes = layout(tree, viewport.width); //#layout
const records = paint(boxes);               //#paint
gpu.composite(layers(records));             //#composite`;

const css = `body { margin: 0; font: 16px/24px sans-serif; } //#cssom
h1 { font-size: 32px; line-height: 40px; margin: 0 0 8px; } //#cssom
.note { margin: 0; color: gray; }        //#cssom
.ad { display: none; }                   //#cssom,tree`;

const props = `// ${c.sizeOrPlace}
box.style.width = "160px";               //#width
box.style.top = "24px";                  //#top
// ${c.pixelsOnly}
box.style.color = "orange";              //#color
// ${c.gpuOnly}
box.style.transform = "translateX(48px)"; //#transform
box.style.opacity = "0.4";               //#opacity`;

const box = `.box {
  position: relative;                    //#top
  will-change: transform; /* ${c.ownLayer} */ //#transform,opacity
}`;

const thrash = `// ${c.eachRead}
for (const bar of bars) {
  const w = bar.offsetWidth;             //#interleaved
  bar.style.width = next(w) + "px";      //#interleaved
}`;

const batch = `// ${c.readFirst}
const widths = bars.map((b) => b.offsetWidth);        //#batched
// ${c.thenWrite}
bars.forEach((b, i) => {
  b.style.width = next(widths[i]) + "px";             //#batched
});`;

  return { pipeline, css, props, box, thrash, batch };
};
