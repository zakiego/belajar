# Contributing

Thanks for looking. Belajar is a personal project with one maintainer, so small, focused pull requests get reviewed fastest. For anything bigger than a bug fix, like a new lesson, open an issue first so we can agree on the approach.

## Setup

- `src/lessons/<slug>/`: one folder per lesson, with its copy, code samples and browser script.
- `src/kit/` and `src/components/`: the runtime and components every lesson shares.
- `src/pages/[...lang]/`: the home page and one page per lesson, built once per locale.

You need Node 24 and pnpm (the version in `package.json`).

```bash
pnpm install
pnpm dev      # http://localhost:4321
```

## Before you open a PR

```bash
pnpm check
pnpm build
bash scripts/check-style.sh
```

CI runs these, plus the style check's own self-test.

## Conventions

- Commits, branches and pull requests follow [docs/style/git.md](docs/style/git.md). In short: [Conventional Commits](https://www.conventionalcommits.org) and one logical change per commit. Belajar has no changelog or versioned releases, so the parts of that file about them don't apply here.
- Text follows [docs/style/writing.md](docs/style/writing.md), code follows [docs/style/code.md](docs/style/code.md), and anything visible follows [docs/style/ui.md](docs/style/ui.md). `bash scripts/check-style.sh` checks the writing rules.
- Lessons follow the rules in `AGENTS.md`: visitors drive every demo, every multi-step demo has Back, and motion is slow and simple.
- Every visible string ships in English and Indonesian. Put it in the lesson's `copy.ts` or in `src/i18n.ts`, never inline in a page or `main.ts`.
- A visible change comes with before and after screenshots in the PR.

`AGENTS.md` has the full set of conventions.

## Security

Found a vulnerability? Don't open an issue or a pull request. Follow [SECURITY.md](SECURITY.md).

## Code of conduct

Taking part means following the [code of conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree your work is released under the [MIT License](LICENSE).
