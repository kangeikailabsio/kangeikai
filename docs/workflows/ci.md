# Continuous integration

What runs on every pull request, and how to run the same things locally.

## Summary

`.github/workflows/ci.yml` runs on every pull request (into any branch, so `epic/*` branches are
covered) and on every push to `main`. A newer push to the same pull request cancels the run in
progress; runs on `main` always finish. `release-please.yml` is separate and unchanged.

All jobs share `.github/actions/setup`: pnpm at the version in `packageManager`, Node 24, and
`pnpm install --frozen-lockfile` with the pnpm store cached.

| Job | What it runs | Locally |
| --- | --- | --- |
| `check` | ESLint and the type checks (`svelte-check` for the client, `tsc` for the rest) | `pnpm lint` and `pnpm check` |
| `build` | The client bundle (with placeholder `PUBLIC_*` values, since they are baked in at build time), a check that `index.html` and `200.html` exist, and the server bundle | `pnpm build` and `pnpm --filter @kangeikai/server build` |
| `unit` | Unit tests of the client, shared and pool packages with coverage, and the server's unit tests | `pnpm test:unit`, `pnpm test:coverage` |
| `integration` | The server's whole suite with coverage: Colyseus rooms, the LiveKit token route and the auth routes against PostgreSQL from Testcontainers (Docker is on the runner) | `pnpm --filter @kangeikai/server test:coverage` |
| `e2e` | The Playwright suite against PostgreSQL and LiveKit from `docker-compose.dev.yml`, split into three groups of spec files that run in parallel, each on its own runner with its own stack; Chromium is cached; the report, traces and videos are uploaded when a test fails | `pnpm dev:infra`, then `pnpm test:e2e` (or `pnpm test:e2e tests/presence.spec.ts`) |

## Where a test goes

A test is end-to-end only when it needs at least one of:

1. **Two or more people** seeing each other's actions.
2. **The whole stack**: sign-in, LiveKit rooms, reload and resume.
3. **A real browser**: layout geometry, focus, media capture, the mouse over the canvas.

Everything else is Vitest: client logic, and the Colyseus rooms in the server's integration tests.

Entering the office is the expensive step of an e2e test. Checks that need the same setup share one
test, split with `test.step`, instead of entering again for each one. Add a step to an existing test
before writing a new one.

## How the e2e suite runs

- The client is the **production build** (`vite build`, then `vite preview`), not the dev server,
  which compiles modules as the browser asks for them and made every entry much slower.
- Tests share one database, one `office` room and the dev LiveKit server, so they cannot run side by
  side on one machine. The workflow splits the spec files into **three groups of about the same
  duration** (the matrix in the `e2e` job), each on its own runner with its own stack. Each group
  shows up as its own check, `e2e (<group name>)`.
- On CI a failing test is **retried once**. One that passes then is listed as *flaky* in the job's
  log: it does not fail the pull request, but it is something to fix.
- Everything runs on every pull request.
- **Budget:** the slowest e2e job stays under 3 minutes. When it does not, move a spec to a shorter
  group, and add a group only when all of them are over.

A new spec file has to be added to a group in `.github/workflows/ci.yml`: the `check` job fails and
names the file if one is missing, so a test can never be left out by accident.

## Coverage

Each package that has tests has a `test:coverage` script (Vitest, v8) with thresholds of 90% for
lines, statements, functions and branches, set in its Vitest config. Only the logic
counts: the config of each package lists what it leaves out and why (the Phaser scene and views, the
`$state` stores, thin SDK adapters, entry points and generated code). That is the code the project
checks in a browser or with the e2e suite instead of unit tests (`AGENTS.md`).

When a threshold fails the job fails; the HTML report is uploaded as an artifact (`coverage-unit`,
`coverage-server`) and is also in `<package>/coverage/index.html` after a local run.

## Required checks

Branch protection is a repository setting, not part of the workflow. Suggested: require `check`,
`build`, `unit` and `integration` on `main`, and add the three `e2e (...)` checks once they have proved stable on
GitHub's runners (it depends on WebRTC between Chromium and a LiveKit container).

## Notes

- Actions are pinned to a major version (`@v4`). Pinning to a commit SHA is stricter and can be done
  with a dependency update tool later.
- The jobs run in parallel and each installs the dependencies from the cache. The integration and
  e2e jobs need Docker, which GitHub-hosted Ubuntu runners provide.
- The e2e job downloads only the Chromium binary (cached per Playwright version), not its system
  libraries: the runner image ships Google Chrome, so they are already installed. Installing them
  through apt stalled a runner for 4 to 5 minutes in about every other run (#319). If an image update
  ever breaks Chromium's launch for a missing library, switch the suite to the preinstalled Chrome
  (`channel: 'chrome'`) rather than bringing the apt step back.
- Contributors need Docker only for `test:integration`, `test:coverage` of the server and `test:e2e`;
  `pnpm test:unit` needs nothing else.
