// Adds preload links to every built page, so a phone starts the downloads it needs at once:
// - <link rel="modulepreload"> for every chunk a page's module scripts import. Without it the
//   browser fetches the lesson script, parses it, then fetches runner, ui-sdk and the rest one
//   level at a time, and the demo sits empty for each round trip.
// - <link rel="preload" as="font"> for the Latin font files. <Font preload> filters by subset,
//   which local fonts don't carry, so it would preload Latin Extended too.
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, posix } from "node:path";

const SCRIPT = /<script type="module" src="(\/_astro\/[^"]+\.js)"/g;
// Static imports only: `import"./a.js"` and `from"./a.js"`. Dynamic import() stays lazy.
const STATIC_IMPORT = /(?:\bfrom|\bimport)\s*["'](\.\/[^"']+\.js)["']/g;
const LATIN_FACE = /@font-face\{[^}]*src:url\("([^"]+\.woff2)"\)[^}]*unicode-range:U\+0000-00FF,/g;

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

export default function preload() {
  return {
    name: "belajar:preload",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const deps = new Map();

        async function collect(url, seen) {
          if (seen.has(url)) return;
          seen.add(url);
          if (!deps.has(url)) {
            const code = await readFile(join(root, url), "utf8");
            deps.set(url, [...code.matchAll(STATIC_IMPORT)].map((m) => posix.join(posix.dirname(url), m[1])));
          }
          for (const dep of deps.get(url)) await collect(dep, seen);
        }

        let pages = 0;
        for await (const file of htmlFiles(root)) {
          const html = await readFile(file, "utf8");
          const fonts = new Set([...html.matchAll(LATIN_FACE)].map((m) => m[1]));
          const modules = new Set();
          for (const m of html.matchAll(SCRIPT)) await collect(m[1], modules);
          const links =
            [...fonts].map((url) => `<link rel="preload" href="${url}" as="font" type="font/woff2" crossorigin>`).join("") +
            [...modules].map((url) => `<link rel="modulepreload" href="${url}">`).join("");
          if (!links) continue;
          // Right after <title>, ahead of the inlined CSS, so the requests go out first.
          await writeFile(file, html.replace("</title>", `</title>${links}`));
          pages++;
        }
        logger.info(`preload links added to ${pages} pages`);
      },
    },
  };
}
