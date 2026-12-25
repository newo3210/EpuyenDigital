# Design: vercel-shared-build

## Context

The live Vercel project builds the Next panel. Recent builds run `npm ci`, then `npm run build -w @epuyen/shared && npm run build -w @epuyen/web`. The shared compile fails with `TS2688` because `packages/shared/tsconfig.json` sets `"types": ["node"]` and `@types/node` is not installed.

Evidence:

- Root `npm ci` on Node 24 adds 543 packages, installs `@types/node`, and the shared build exits 0.
- `npm ci` inside `apps/web` adds about 390 packages, installs `typescript` only because `eslint-config-next` depends on it, omits `@types/node`, and the shared build fails with the same `TS2688`.
- The October production deploy installed from the repository root (`cd ../.. && npm ci`) and compiled the web app. The current command no longer changes into the repository root.
- `NODE_ENV=production npm ci` at the root omits every devDependency and installs about 91 packages. The Vercel log shows the eslint deprecation warning and `typescript` resolving, so the failure is a workspace-scoped install.

`apps/web/tsconfig.json` includes test files, `vitest.config.ts`, and `"types": ["node", "vitest/globals"]`. A web install that only restores `@types/node` would still miss `vitest` and `@vitejs/plugin-react` during `next build`.

After the shared package compiles, current `main` fails `next build` with `UnhandledSchemeError` for `node:crypto`. Client components import `@epuyen/shared`, and that barrel re-exports `credentials.ts`. `instrumentation.ts` loads `request-error.ts`, which imports `digest-ref.ts` and `node:crypto`.

## Goals / Non-Goals

- Make the shared compile and the Next build succeed from the install Vercel actually runs.
- Keep local `npm ci` at the repository root working.
- Do not deploy, merge, or change production data.

## Decisions

1. **Declare compile packages on the workspaces that compile.** `@epuyen/shared` lists `@types/node` and `typescript`. `@epuyen/web` lists those plus `@types/react`, `@types/react-dom`, and `vitest`. Root devDependencies stay, so existing local scripts keep working.
2. **Install the workspace root.** Root `vercel.json` uses `npm ci --include-workspace-root`, which installs root devDependencies even when npm treats the current directory as `apps/web`.
3. **Cover an `apps/web` Root Directory.** `apps/web/vercel.json` installs and builds from the repository root with `cd ../.. && npm ci`, matching the last successful production install. If the Vercel Root Directory is the repository root, that nested file is unused and the root `vercel.json` applies.
4. **Do not move the compiler into runtime dependencies.** These packages are required to build, and the workspace manifests are enough for the panel install.
5. **Keep the shared barrel free of Node crypto.** Remove the credentials re-export from `@epuyen/shared` and publish `@epuyen/shared/credentials` for server callers. `digestRef` uses `crypto.subtle` so instrumentation can hash a digest without `node:crypto`. The letters-only prefix stays the same.
6. **Resolve the credentials subpath in Vitest.** The web and worker test aliases map `@epuyen/shared` to source. A more specific alias maps `@epuyen/shared/credentials` to `credentials.ts`.
7. **Use `next/link` for the catalog anchors.** `next build` treats the raw anchors in the knowledge admin and consult views as errors.

## Layer mapping

| Layer | Path |
|---|---|
| Presentation / HTTP | unchanged |
| Application / services | unchanged |
| Application / services | `apps/web/src/features/errors/digest-ref.ts` and its server callers | Same digest reference, Web Crypto instead of `node:crypto` |
| Infrastructure / persistence | `apps/web/src/infrastructure/repositories/whatsapp-lines.ts`, `apps/web/src/infrastructure/supabase-inbound-store.ts`, `supabase/seed/seed.ts` | Import credential helpers from `@epuyen/shared/credentials` |
| Infrastructure / build | `vercel.json`, `apps/web/vercel.json`, workspace `package.json` files, `package-lock.json`, `packages/shared/src/index.ts` | Install and compile inputs; client-safe shared barrel |
| Contracts | unchanged |

## Risks

- If Vercel ignores both `vercel.json` files and keeps a dashboard install command of `npm ci` inside `apps/web`, the workspace package declarations still have to make the compile succeed. Verification covers that install shape.
- Preview builds also need the public Supabase variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Those names are project configuration, not repository files.
