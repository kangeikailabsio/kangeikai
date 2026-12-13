# AGENTS.md

Instructions for AI coding agents working in this repository. This is the single source of
truth for agent instructions — tool-specific files (e.g. `CLAUDE.md`) only import this one.

## What this project is

Kangeikai is an open source (AGPL-3.0), self-hostable "virtual office" in the style of
Gather.town: a 2D shared map where people move avatars and get proximity-based voice/video
chat. See `docs/mvp-plan.md` for the product plan.

## Stack (fixed — do not substitute without discussing it with the maintainer first)

- **Monorepo**: pnpm workspaces (`apps/*`, `packages/*`), no Turborepo yet.
- **Client** (`apps/client`): SvelteKit, running as a static SPA (`adapter-static`,
  `ssr = false` globally in `src/routes/+layout.ts`) — no Node runtime needed to serve it.
  The one exception is the landing page at `/`: `src/routes/+page.ts` sets `prerender = true`
  and `ssr = true` so it is rendered to static HTML at build time (search engines and link
  previews need real content). Because that HTML is `index.html`, the SPA fallback is
  `200.html` (see `vite.config.ts`) — the static host must serve `200.html` for any path that
  is not a file.
- **Rendering**: Phaser.js for the 2D map/avatar canvas.
- **Map authoring**: Tiled, exported as JSON and loaded via Phaser's Tiled loader.
- **Realtime sync**: Colyseus (in-memory room state — rooms are never persisted).
- **Auth**: [better-auth](https://www.better-auth.com), mounted on the Express app of
  `apps/server` under `/api/auth/*` (the client is a static SPA and cannot host it). Email and
  password plus Google. Config lives in `apps/server/src/auth/` and is read from env vars that
  the server requires at boot (`apps/server/.env.example`). Joining the Colyseus room uses a
  short-lived signed ticket (`POST /api/session-ticket`, checked in `OfficeRoom.onAuth`) instead
  of the session cookie, and `PUT /api/profile` is how the account's name and avatar are saved.
- **Database**: PostgreSQL through Drizzle ORM (`pg` driver). It holds identity and profile
  only. Better-auth's ids are integer identity columns. Migrations are SQL files in
  `apps/server/drizzle`, applied with `pnpm --filter @kangeikai/server db:migrate`.
- **Voice/video**: LiveKit, self-hosted.
- **Styling**: plain CSS in Svelte's native scoped `<style>` blocks — no CSS framework.
- **Validation**: Valibot — the only schema/validation library, for form input, `localStorage`
  parsing, and network payloads.
- **Lint/format**: ESLint via `@antfu/eslint-config`, one root-level `eslint.config.js` for the
  whole workspace. No Prettier.
- **Testing**: Vitest for pure/deterministic logic (e.g. movement/collision math). Playwright
  (`e2e/`, Chromium only) for behavior that needs the real app with several people at once —
  assert on the DOM and visible state, never on canvas pixels; `pnpm test:e2e` after
  `pnpm dev:infra`. `docs/workflows/ci.md` says when a test is e2e and when it is not. No automated canvas-rendering assertions: validate how the map looks manually
  in a browser.
  Tests that need PostgreSQL use Testcontainers (`@testcontainers/postgresql`): a throwaway
  container per test file, tables truncated between tests, nothing but Docker required. Never
  point a test at the developer's own database.
  `pnpm test:unit` and `pnpm test:integration` run each kind on its own; `pnpm test:coverage` checks
  the thresholds (90% of lines, statements and functions, 90% of branches) on the logic only. What a
  package leaves out of coverage is listed, with the reason, in its Vitest config: a new exclusion
  needs the same. A test of code in `packages/shared` lives in `packages/shared/tests`.
- **CI**: `.github/workflows/ci.yml` runs on every pull request and on pushes to `main`: `check`
  (lint and type checks), `build`, `unit`, `integration` and `e2e`. See `docs/workflows/ci.md`; `release-please.yml` is separate.
- **Git hooks**: native git hooks, no wrapper package (no Husky). The tracked source of truth
  is `.githooks/` — `pre-commit` (runs `lint-staged`, which runs `eslint --fix` on staged
  files) and `commit-msg` (runs `commitlint` against `@commitlint/config-conventional`, so
  commit messages must follow Conventional Commits). `.git/hooks/` isn't versioned by git, so
  **after cloning, run once**:
  `cp .githooks/pre-commit .githooks/commit-msg .git/hooks/ && chmod +x .git/hooks/pre-commit .git/hooks/commit-msg`
  (a deliberate deviation from the originally-planned `simple-git-hooks` package — a plain
  git hook needs no extra dependency).
- **Releases/changelog**: [release-please](https://github.com/googleapis/release-please),
  configured in `release-please-config.json` / `.release-please-manifest.json`, single version
  for the whole monorepo (root `package.json`'s `version`), driven entirely by Conventional
  Commits on `main`: `feat` → minor, `fix`/`perf`/`refactor`/anything else → patch (pre-1.0,
  via `bump-minor-pre-major`). The `release-please.yml` workflow keeps an up-to-date release PR
  open on every push to `main`; merging it cuts the tag, `CHANGELOG.md` entry, and GitHub
  Release. Never hand-edit `CHANGELOG.md` or the version fields it manages — they're
  regenerated by the bot. See `docs/workflows/versioning.md` for the full flow.

## Conventions

- Source file names are kebab-case (enforced by `unicorn/filename-case`), except SvelteKit's
  reserved route filenames (`+page.svelte`, `+layout.ts`, `+server.ts`, etc.).
- Identity comes from accounts (better-auth) — there are no guests. Name and avatar live on the
  account (the `user` table), not in `localStorage`.
- The database holds identity and profile only. Colyseus room state stays in memory and resets
  on server restart; do not move gameplay state into Postgres without discussing it first.
- Auth tables are generated, not hand-written: change `apps/server/src/auth/auth-options.ts`,
  run `pnpm --filter @kangeikai/server db:generate-auth-schema` (rewrites `src/db/schema.ts`)
  and then `db:generate` (a new SQL migration). See `docs/local-development.md` for the local
  stack.
- Cross-package/module imports always use SvelteKit's `$lib` alias with an absolute path from
  `src/lib` — never a relative `../` import — including in test files (see `vitest.config.ts`'s
  `sveltekit()` plugin, needed for the alias to resolve there too).
