---
name: belajar-pr
description: Open a pull request in zakiego/belajar the repo's way. Branches from origin/main, runs the checks, and opens a draft PR against main with a TL;DR-first body. Use when asked to "open a PR", "create a PR", "ship this", or "/pd" in the belajar repo. Overrides the generic github-create-pr skill here.
---

# Belajar PR

## Before pushing

1. The branch is based on `origin/main`, and the PR targets `main`. Merging to `main` deploys the site, so the PR has to be ready to ship.
2. Commits are Conventional Commits, one logical change each, with the build passing at every commit (`docs/style/git.md`). Scopes in use: `lessons`, `home`, `layout`, `kit`, `i18n`, `og`, `style`, `ci`. Belajar has no changelog or versioned releases, so skip those parts of `git.md`.
3. Run the checks:
   ```bash
   pnpm check
   pnpm build
   bash scripts/check-style.sh
   ```
4. Copy changed? Both the English and the Indonesian strings are updated, in `copy.ts` or `src/i18n.ts`.
5. Visible change? You have before and after screenshots.
- No em dashes in code, comments, docs or the PR. English everywhere except Indonesian lesson copy.

## Open it

- Draft, assigned to `zakiego`, labels picked from `gh label list`.
- Body through `--body-file`, never inline. No session links.
- Title is the main commit's subject, Conventional Commits style.

```bash
gh pr create --draft --base main --assignee zakiego --label <label> --title "<type(scope): subject>" --body-file /tmp/belajar-pr.md
```

Body shape (one line per paragraph, GitHub reflows them):

```md
TL;DR: <one or two sentences on what changes for someone reading Belajar>

## What changed
- <one line per logical change>

## How I checked
- <commands run and their result>
- <screenshots for visible changes>
```

When the user asked for the PR, push and create it without showing a draft first, then send the link. Otherwise show the title and body and wait.
