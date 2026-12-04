# Belajar

Interactive lessons on how the web works. Press each step, watch the data move, and read the code that runs it.

[Website](https://belajar.zakiego.com)

> [!NOTE]
> Belajar is experimental and still early. Lessons may change or move between updates, so a link to one might need updating later.

![Belajar: interactive lessons on how the web works](https://belajar.zakiego.com/og/index.png)

The site ships in English (`/`) and Indonesian (`/id/`). Every lesson is a stack of small demos you drive yourself: nothing autoplays, and the code beside each demo lights up the lines for the current step.

## Features

- 80 lessons across eight tracks: Networking, Web, Security, Backend, JavaScript, Systems, DevOps, and Data & AI. The full list is on [the home page](https://belajar.zakiego.com).
- Every demo has Next and Back, so you can step through at your own pace and rewind a step halfway.
- Code sits beside each demo and lights the lines for the current step.
- Each lesson has one or more topics, and each of the 16 topics has its own page.
- Every lesson ships in English and Indonesian, with its own share image per language.
- A static site with no sign-up, no tracking cookies and nothing to install.

## How it works

Astro builds a static site, served from Cloudflare Workers static assets. Inputs and buttons are ui-sdk web components. Share images are drawn at build time with satori and resvg.

The shared parts:

| Part | What it does |
| --- | --- |
| `Demo` | A section: heading, the stage on the left, code on the right |
| `StepStage` + `kit/runner` | A stage with Back and Next. Each step has a caption, a button label and an `enter(ctx)` that draws into the panel |
| `FlowNodes` + `kit/flow` | A row of nodes (browser, server, database). `flow.move()` slides a packet between two of them |
| `kit/pipe` | input → operation → output, with arrows that draw and a ring that fills |
| `CodeBlock` + `lightCode()` | Code beside the demo. End a line with `//#tag` and light it from a step with `lightCode(name, "tag")` |

Every `await` inside a step goes through `ctx` (`ctx.wait`, `ctx.run`, `ctx.animate`, `flow.move`), so Back can cancel a step halfway.

## Quick start

```bash
pnpm install
pnpm dev      # http://localhost:4321
```

## Deployment

Every push to `main` builds and deploys through Cloudflare Workers Builds. `pnpm run deploy` deploys by hand.

## Development

```bash
pnpm check    # typecheck
pnpm build    # static site in dist/
bash scripts/check-style.sh
```

To add a lesson:

1. Add an entry to `src/lessons.ts`: slug, minutes, icon, one or more topic ids from `topics` (the main one first), and a title and one-line summary for each locale. The home page, the topic pages, share images and sitemap pick it up. A new topic goes in `topics` with its English and Indonesian name, and in one track.
2. Create `src/pages/[...lang]/<slug>/index.astro` with `export const getStaticPaths = localeParams`, the `Lesson` layout and one `Demo` per idea. It builds at `/<slug>/` and `/id/<slug>/`.
3. Put every visible string in `src/lessons/<slug>/copy.ts` (an `en` and an `id` object of the same shape), the code samples in `code.ts`, and the browser script in `main.ts`, which reads its strings with `pick(copy)`.

## Contributing

Bug reports and small fixes are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup and the conventions, and the [code of conduct](CODE_OF_CONDUCT.md) applies. Report a vulnerability privately, the way [SECURITY.md](SECURITY.md) describes.

## License

[MIT](LICENSE)
