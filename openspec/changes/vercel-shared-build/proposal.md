## Why

`main` cannot deploy. The Vercel build compiles `@epuyen/shared` with `tsc`, and that compile stops with `TS2688: Cannot find type definition file for 'node'`. A root `npm ci` installs `@types/node` and the shared build succeeds. The failing Vercel install adds far fewer packages than that root install, and the same `TS2688` is reproduced by running `npm ci` inside `apps/web`, which installs the web workspace and skips root devDependencies such as `@types/node`. After that compile succeeds, `next build` on current `main` still fails because client and instrumentation bundles import `node:crypto`.

Roadmap: **Phase 7 — Operación**. Requirement: **OPS-05** (deployment runbook for the panel). This change does not add product behavior. It makes the already-merged `main` app able to compile on Vercel.

## What Changes

- Declare the packages required to compile `@epuyen/shared` and `@epuyen/web` on those workspaces, so a workspace install still has `typescript`, `@types/node`, React types, and `vitest`.
- Install the workspace root during the Vercel install, including when the command runs from `apps/web`.
- Keep `node:crypto` out of the browser and instrumentation bundles: credential helpers move to a server export, and the error digest reference uses Web Crypto.
- Point the two catalog links at `next/link`, because `next build` fails the existing `@next/next/no-html-link-for-pages` errors.
- Keep the existing production deploy target. Do not promote a deployment and do not change Supabase.

## Capabilities

### New Capabilities

- `vercel-shared-build`: the panel build installs the type packages and compiler that `packages/shared` and `apps/web` need, then compiles both workspaces.

### Modified Capabilities

- None. Product requirements stay as specified.

## Impact

- `packages/shared/package.json`, `apps/web/package.json`, `package-lock.json`
- `vercel.json` and `apps/web/vercel.json`
- Root `ARCHITECTURE_SDD.md` and `STUDENT_DECISION_LOG.md`
- Out of scope: merging the schema bridge, redeploying the worker, webhook secret conversion, and knowledge walkthroughs.
