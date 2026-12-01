# Kelas

Interactive lessons on how the web works. Press each step, watch the data move, and read the code that runs it.

Live at [kelas.zakiego.com](https://kelas.zakiego.com).

| Lesson | Path |
| --- | --- |
| How HTTPS works | [/https](https://kelas.zakiego.com/https/) |
| How JWT login works | [/jwt](https://kelas.zakiego.com/jwt/) |

## Run it

```bash
pnpm install
pnpm dev      # http://localhost:4321
pnpm check    # typecheck
pnpm build    # static site in dist/
```

Every push to `main` builds and deploys through Cloudflare Workers Builds. `pnpm run deploy` deploys by hand.

## Add a lesson

1. Add an entry to `src/lessons.ts` (slug, title, one-line summary, topic, minutes, icon). The home page, share image and sitemap pick it up.
2. Create `src/pages/<slug>/index.astro` with the `Lesson` layout and one `Demo` per idea.
3. Put the lesson's code samples in `src/lessons/<slug>/code.ts` and its browser script in `src/lessons/<slug>/main.ts`.

The shared parts:

| Part | What it does |
| --- | --- |
| `Demo` | A section: heading, the stage on the left, code on the right |
| `StepStage` + `kit/runner` | A stage with Back and Next. Each step has a caption, a button label and an `enter(ctx)` that draws into the panel |
| `FlowNodes` + `kit/flow` | A row of nodes (browser, server, database). `flow.move()` slides a packet between two of them |
| `kit/pipe` | input → operation → output, with arrows that draw and a ring that fills |
| `CodeBlock` + `lightCode()` | Code beside the demo. End a line with `//#tag` and light it from a step with `lightCode(name, "tag")` |

Every `await` inside a step goes through `ctx` (`ctx.wait`, `ctx.run`, `ctx.animate`, `flow.move`), so Back can cancel a step halfway.

## Stack

Astro (static), ui-sdk web components for inputs and buttons, Cloudflare Workers static assets. Share images are drawn at build time with satori and resvg.
