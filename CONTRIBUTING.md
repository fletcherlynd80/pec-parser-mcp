# Contributing

Thanks for helping improve pec-parser-mcp. A first contribution should take less than 10 minutes to set up.

## Ground rules

- **Never commit or attach real PEC messages**, personal data or real certificates, not even "anonymized" ones. Use
  synthetic fixtures with reserved domains (`example.com`, `example.org`, `example.net`). See
  [tests/fixtures/README.md](tests/fixtures/README.md).
- Keep the parser offline and deterministic: no network calls, no external APIs.
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## Setup

1. Fork the repository on GitHub and clone your fork:

   ```bash
   git clone https://github.com/<your-user>/pec-parser-mcp.git
   cd pec-parser-mcp
   ```

2. Install dependencies (Node.js 22.12 or later):

   ```bash
   npm ci
   ```

## Test and lint

Run all checks before opening a pull request. CI runs the same commands on Node 22.x and 24.x.

```bash
npm run lint
npm run typecheck
npm test              # or: npm run test:coverage
npm run build
```

- Add or update Vitest tests in `tests/` for every change in behavior. Tests assert on public behavior, not internals.
- Coverage thresholds are enforced by `npm run test:coverage` (see `vitest.config.ts`).
- Changing the output contract requires bumping `SCHEMA_VERSION` in `src/schema.ts` and a CHANGELOG entry.
- Format with Prettier: `npx prettier --write .`

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat(filter): classify presa-in-carico receipts
fix(daticert): accept lower-case zone attribute
docs: clarify Claude Desktop setup
test: add fixture for virus detection notice
```

Allowed types: `feat`, `fix`, `docs`, `test`, `ci`, `chore`, `refactor`, `perf`. Mark breaking changes with `!`.

## Pull requests

1. Create a branch from `main`: `git checkout -b feat/short-description`.
2. Keep pull requests small and focused; one logical change per commit.
3. Make sure lint, typecheck, test and build pass locally.
4. Update README.md and CHANGELOG.md (section `Unreleased`) when behavior or output changes.
5. Open the pull request against `main` and describe what changed and why. CI must be green before review.
