# AGENTS.md

Kelas is a static Astro site of interactive lessons, served at https://kelas.zakiego.com from the Cloudflare Worker `kelas` (account Zakiego Lab). Pushing to `main` deploys it through Workers Builds. Public repo: zakiego/kelas.

## Commands

- `pnpm dev`: dev server on :4321
- `pnpm check`: `astro check` (needs TypeScript 6, so don't bump it to 7)
- `pnpm build`: static output in `dist/`, including the share images and the sitemap

## Layout

```
src/
  i18n.ts              locales (en at /, id at /id/), URL helpers, copy shared by every page
  lessons.ts           lesson registry with per-locale title, summary and topic
  brand.ts             the Kelas mark (hand-drawn notebook): header, favicon, touch icon, share cards
  layouts/Base.astro   head tags, site header and footer
  layouts/Lesson.astro lesson hero, back link, next lesson
  components/          Demo, Stage, StepStage, FlowNodes, CodeBlock, Icon
  kit/                 browser runtime shared by every lesson: runner, flow, pipe, code, icons, lang, util
  lessons/<slug>/      one folder per lesson: copy.ts (en + id text), code.ts (samples), main.ts (demos), <slug>.css
  pages/[...lang]/     home and one page per lesson, built once per locale
  og/card.ts           share image and touch icon renderer (satori + resvg, build time only)
  styles/              global.css (tokens, buttons, fields) and lesson.css (shared lesson parts)
```

## Rules for lessons

- Visitors drive every demo. Nothing autoplays, inputs start empty, and Next waits for what the step needs.
- Every multi-step demo has Back. Inside a step's `enter(ctx)`, await only through `ctx` or `flow.move`, so Back can cancel it.
- Motion is slow and simple: SVG lines that draw, rings that fill, a packet sliding between nodes. Animate `transform` and `opacity`, never layout properties.
- Captions are one short line and show at once, never typed out.
- Code beside a demo lights the lines for the current step (`//#tag` plus `lightCode`).
- Inputs, buttons, sliders and toggles are ui-sdk web components (`@ui-sdk/web`). Don't hand-roll widgets with `role=`.
- Dark only. Colors come from the tokens in `src/styles/global.css`.
- Code is in English. Visible copy ships in English and Indonesian: every string lives in `copy.ts` (lessons) or `src/i18n.ts` (site), never inline in a page or `main.ts`. `main.ts` picks its locale with `pick(copy)` from `kit/lang`, which reads `<html lang>`.
