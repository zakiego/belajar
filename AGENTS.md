# AGENTS.md

Belajar is a static Astro site of interactive lessons, served at https://belajar.zakiego.com from the Cloudflare Worker `belajar` (account Zakiego Lab). Pushing to `main` deploys it through Workers Builds. Public repo: zakiego/belajar.

## Layout

```
src/
  i18n.ts              locales (en at /, id at /id/), URL helpers, copy shared by every page
  lessons.ts           topics, tracks and the lesson registry (per-locale title and summary, one or more topics)
  brand.ts             the Belajar mark (hand-drawn notebook): header, favicon, touch icon, share cards
  layouts/Base.astro   head tags, site header and footer
  layouts/Lesson.astro lesson hero, back link, next lesson
  components/          Demo, Stage, StepStage, FlowNodes, CodeBlock, Icon
  kit/                 browser runtime shared by every lesson: runner, flow, pipe, code, icons, lang, util
  lessons/<slug>/      one folder per lesson: copy.ts (en + id text), code.ts (samples), main.ts (demos), <slug>.css
  pages/[...lang]/     home and one page per lesson, built once per locale
  og/card.ts           share image and touch icon renderer (satori + resvg, build time only)
  styles/              global.css (tokens, buttons, fields) and lesson.css (shared lesson parts)
scripts/               the style check and the T3 worktree scripts
docs/style/            the shared writing, code, ui and git rules
```

## Rules

- Visitors drive every demo. Nothing autoplays, inputs start empty, and Next waits for what the step needs.
- Every multi-step demo has Back. Inside a step's `enter(ctx)`, await only through `ctx` or `flow.move`, so Back can cancel it.
- Motion is slow and simple: SVG lines that draw, rings that fill, a packet sliding between nodes. Animate `transform` and `opacity`, never layout properties.
- Captions are one short line and show at once, never typed out.
- Code beside a demo lights the lines for the current step (`//#tag` plus `lightCode`).
- Inputs, buttons, sliders and toggles are ui-sdk web components (`@ui-sdk/web`). Don't hand-roll widgets with `role=`.
- Dark only. Colors come from the tokens in `src/styles/global.css`.
- Code is in English. Visible copy ships in English and Indonesian: every string lives in `copy.ts` (lessons) or `src/i18n.ts` (site), never inline in a page or `main.ts`. `main.ts` picks its locale with `pick(copy)` from `kit/lang`, which reads `<html lang>`.

## Commands

```bash
pnpm install
pnpm dev                          # dev server at http://localhost:4321
pnpm check                        # astro check (needs TypeScript 6, so don't bump it to 7)
pnpm build                        # static output in dist/, including the share images and the sitemap
bash scripts/check-style.sh       # writing rules (pnpm check:style)
bash scripts/check-style.test.sh  # the style check's self-test
```

CI (`.github/workflows/ci.yml`) runs the site and style checks on every push and PR.

In T3, `t3.json` declares Setup Worktree, Clean Worktree, Site dev, Build and Typecheck. Import the actions in Settings > Projects > Actions.

## Versions and changelog

- Belajar has no version, no changelog and no release tags. Every merge to `main` ships straight to the site.
- The parts of `docs/style/git.md` about the changelog and releases don't apply here. The rest of it does.

## Style

- `docs/style/writing.md`: every piece of text. `bash scripts/check-style.sh` checks it.
- `docs/style/code.md`: every code change.
- `docs/style/ui.md`: the public site's shared look.
- `docs/style/git.md`: branches, commits and pull requests.
- `DESIGN.md`: what is specific to this product's look.

In this repo:

- The site is the product, so there's no separate docs site. The lessons are Astro, not Next.js + Fumadocs, and that's on purpose.
- The site is dark only. There is no light theme to keep in sync.
- Indonesian is allowed in lesson and site copy (`copy.ts`, `src/i18n.ts`). Everything else is English.

## Skills

Repo workflows live in `.agents/skills/` (`.claude/skills` links there). Use them instead of improvising:

- `belajar-pr`: checks and conventions before opening a PR against `main`.
