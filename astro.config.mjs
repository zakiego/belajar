// @ts-check
import { defineConfig, fontProviders } from "astro/config";
import sitemap from "@astrojs/sitemap";
import preload from "./src/integrations/preload.mjs";

// Latin and Latin Extended cover every page in both locales. The <Font> tags in Base.astro
// add a size-matched fallback, so text keeps its line breaks when the web font swaps in on a
// slow phone, and src/integrations/preload.mjs preloads the Latin files.
const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

const inter = "@fontsource-variable/inter/files/inter";
const mono = "@fontsource/jetbrains-mono/files/jetbrains-mono";

export default defineConfig({
  site: "https://belajar.zakiego.com",
  // English at /, Indonesian at /id/. The sitemap pairs them with hreflang links.
  integrations: [sitemap({ i18n: { defaultLocale: "en", locales: { en: "en", id: "id" } } }), preload()],
  build: { inlineStylesheets: "always" },
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Inter",
      cssVariable: "--sans",
      fallbacks: ["sans-serif"],
      options: {
        variants: [
          { src: [`${inter}-latin-opsz-normal.woff2`], weight: "100 900", style: "normal", display: "swap", unicodeRange: [LATIN] },
          { src: [`${inter}-latin-ext-opsz-normal.woff2`], weight: "100 900", style: "normal", display: "swap", unicodeRange: [LATIN_EXT] },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "JetBrains Mono",
      cssVariable: "--mono",
      fallbacks: ["monospace"],
      options: {
        variants: [
          { src: [`${mono}-latin-400-normal.woff2`], weight: 400, style: "normal", display: "swap", unicodeRange: [LATIN] },
          { src: [`${mono}-latin-ext-400-normal.woff2`], weight: 400, style: "normal", display: "swap", unicodeRange: [LATIN_EXT] },
          { src: [`${mono}-latin-500-normal.woff2`], weight: 500, style: "normal", display: "swap", unicodeRange: [LATIN] },
          { src: [`${mono}-latin-ext-500-normal.woff2`], weight: 500, style: "normal", display: "swap", unicodeRange: [LATIN_EXT] },
        ],
      },
    },
  ],
});
