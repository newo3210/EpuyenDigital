# vercel-shared-build

## ADDED Requirements

### Requirement: Shared compile can resolve Node types after the panel install

The Vercel install SHALL leave `@types/node` and `typescript` visible to `packages/shared`. `npm run build -w @epuyen/shared` SHALL finish without `TS2688`.

#### Scenario: Workspace install from the web app

- **WHEN** dependencies are installed with the same workspace scope Vercel uses for the panel
- **THEN** `@types/node` is present
- **AND** the shared build exits 0

#### Scenario: Root install

- **WHEN** dependencies are installed from the repository root with the lockfile
- **THEN** the shared build still exits 0

### Requirement: Web build can typecheck the Next app

After the shared package builds, `npm run build -w @epuyen/web` SHALL be able to resolve Node types, React types, and the Vitest globals referenced by `apps/web/tsconfig.json`.

#### Scenario: Web compile dependencies are installed with the web workspace

- **WHEN** the web workspace install finishes
- **THEN** `@types/node`, `@types/react`, `@types/react-dom`, `@vitejs/plugin-react`, `typescript`, and `vitest` are present

### Requirement: Panel build does not bundle Node crypto

The Next build SHALL compile without reading `node:crypto` from a client or instrumentation bundle. Credential encryption SHALL stay available to server code through a dedicated export. The error digest reference SHALL keep the same letters-only SHA-256 prefix.

#### Scenario: Browser import of the shared package

- **WHEN** a client component imports helpers from `@epuyen/shared`
- **THEN** the production build does not load `packages/shared` credential encryption

#### Scenario: Digest reference stays stable

- **WHEN** the same error digest is hashed twice
- **THEN** both references are equal, 16 letters long, and different digests produce different references
