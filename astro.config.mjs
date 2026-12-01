// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://kelas.zakiego.com",
  // English at /, Indonesian at /id/. The sitemap pairs them with hreflang links.
  integrations: [sitemap({ i18n: { defaultLocale: "en", locales: { en: "en", id: "id" } } })],
  build: { inlineStylesheets: "always" },
});
