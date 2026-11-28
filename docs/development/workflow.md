# Development workflow

[日本語](./ja/workflow.md)

This guide covers tests, development commands, code conventions, and commit checks for contributors.
For installation and startup, see the [README](../../README.md).
File paths in this guide are relative to the repository root.

## Tests

Run the unit, integration, and end-to-end (E2E) tests from the repository root.

```bash
npm test
```

| Suite       | Location            | What it covers                                                                                                                 |
| ----------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Unit        | `test/unit/`        | Success and failure cases for individual functions                                                                             |
| Integration | `test/integration/` | Tool and SDK interaction, shared server creation and shutdown, and how HTTP requests are accepted, rejected, or disconnected   |
| E2E         | `test/e2e/`         | Starting a separate process, stdio and HTTP connections, listing and calling tools, CLI and configuration errors, and shutdown |

The automated tests supply fixture data for YouTube API responses.
E2E tests for normal startup and configuration errors launch the compiled `dist/src/index.js`.
Video retrieval tests use a test entry point that calls the compiled `runApplication` and passes it a factory
for an SDK client that connects to a local HTTP server. This exercises MCP requests and responses,
connection closure, and signal-driven shutdown through the production startup and shutdown paths.
Use MCP Inspector to check connectivity to the live YouTube API.

Use `npm run test:e2e` to run only E2E tests or `npm run test:watch` to rerun unit and integration tests on changes.
Both `npm test` and `npm run test:e2e` build the server first. The `include` setting in `vitest.config.mjs`
limits discovery to `test/**/*.test.ts`, so Vitest skips the test files that TypeDoc copies into `docs/api/`.

See [Testing and case management](./testing.md) for case definitions, registration checks, and catalog exports.

## Development commands

For implementation changes, see [Architecture and internal API](./architecture.md).
For test changes, see [Testing and case management](./testing.md).
The [dependency reference](./dependencies.md) describes where and why the project uses each dependency.
Update it when you add or remove a package or change its role.

| Command                     | Purpose                                                                                                   |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run dev`               | Run the TypeScript server over stdio in watch mode. Stop it with `Ctrl+C`.                                |
| `npm run dev:http`          | Run the TypeScript server over HTTP in watch mode. Stop it with `Ctrl+C`.                                 |
| `npm run typecheck`         | Check types without emitting JavaScript.                                                                  |
| `npm run lint`              | Run ESLint checks.                                                                                        |
| `npm run lint:fix`          | Apply fixes supported by ESLint.                                                                          |
| `npm run format`            | Format files with Prettier.                                                                               |
| `npm run format:check`      | Check file formatting.                                                                                    |
| `npm run format:diff`       | Preview the diff that formatting would produce, without changing files.                                   |
| `npm run spellcheck`        | Check spelling with the shared configuration.                                                             |
| `npm test`                  | Build the server, then run unit, integration, and E2E tests.                                              |
| `npm run test:e2e`          | Build the server, then run only the E2E tests.                                                            |
| `npm run test:watch`        | Run unit and integration tests in watch mode.                                                             |
| `npm run test:cases:check`  | Match case definitions against registered test IDs and file locations.                                    |
| `npm run test:cases:export` | Export case descriptions as Markdown and CSV.                                                             |
| `npm run clean`             | Remove `dist`.                                                                                            |
| `npm run build`             | Remove the old `dist` directory and generate runnable JavaScript.                                         |
| `npm start`                 | Start the compiled server over stdio.                                                                     |
| `npm run start:http`        | Start the compiled server over HTTP.                                                                      |
| `npm run inspect`           | Build the server, then launch MCP Inspector.                                                              |
| `npm run check`             | Check types, lint, formatting, spelling, the build, all tests, case registrations, and API documentation. |
| `npm run docs:build`        | Generate and validate the API documentation with TypeDoc.                                                 |
| `npm run deps:graph`        | Generate Mermaid diagrams of the dependencies in `src`, both overall and by directory.                    |

`npm run format:diff` runs the [diff script](../../scripts/format-diff.sh) in Bash.
It exits successfully whether or not formatting would change any files.
A failure to run the formatter or produce the diff returns a nonzero exit code.

`npm run docs:build` writes the site to `docs/api/`. Open `docs/api/index.html` in a browser to inspect it.
Git ignores the generated files. A TypeDoc warning fails the build.

The English developer guides are in `docs/development/`. Each has a Japanese counterpart with the same filename in
`docs/development/ja/`. When a command, condition, or behavior described in a guide changes, update both versions
in the same pull request. In the generated HTML, check links between guides and the link to the other language.

`npm run deps:graph` analyzes dependencies between modules under `src/` and writes Mermaid diagrams to
`.cache/dep-graph/`. Each arrow points from the referring module to the module it uses.
The graph covers dependencies that survive compilation to JavaScript. It excludes type-only references such as
`import type`, and modules under `src/errors/`, `src/result/`, and `src/logging/`.

| Output path                           | Contents                                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `all.mmd`                             | All modules included in the analysis                                                                       |
| `by-directory/<source-directory>.mmd` | Modules directly in the selected directory, highlighted alongside their direct dependencies and dependents |

The command generates a separate diagram for each directory that directly contains files included in the analysis.
For example, open `by-directory/src/tools/getVideoTranscript.mmd` for the transcript retrieval tool,
or `by-directory/src.mmd` for files directly under `src/`.
The command manages `by-directory/` and removes obsolete `.mmd` files on each run.
Git ignores these generated diagrams.

## Code conventions and formatting

| Requirement                                                              | Tool or rule                                              |
| ------------------------------------------------------------------------ | --------------------------------------------------------- |
| Group and sort imports                                                   | ESLint `simple-import-sort/imports`                       |
| Prohibit module references beginning with `../`                          | ESLint `no-restricted-imports` and `no-restricted-syntax` |
| Restrict dependencies between shared infrastructure and application code | ESLint `no-restricted-imports` and `no-restricted-syntax` |
| Require braces for `if`, `else`, and loops                               | ESLint `curly: ['error', 'all']`                          |
| Collapse consecutive blank lines and format line breaks inside blocks    | Prettier                                                  |

The plugin sorts imports into groups. Side-effect imports come first, followed by `node:` modules,
external packages, internal aliases such as `#src`, and relative paths. Side-effect imports keep their relative order.
Ternary expressions are allowed. Use a single import sorter to avoid conflicting ESLint rules or Prettier plugins.

Use the following aliases for imports that would go through a parent directory.
The `imports` field in `package.json` defines them. Omit the file extension from the alias.

| Alias        | Target                                    | Example                                      |
| ------------ | ----------------------------------------- | -------------------------------------------- |
| `#src/*`     | Application code                          | `#src/tools/getVideoInfo/handleGetVideoInfo` |
| `#lib/*`     | Shared infrastructure                     | `#lib/logger/index`                          |
| `#test/*`    | Tests, case definitions, and test helpers | `#test/cases/helpers`                        |
| `#scripts/*` | Development scripts                       | `#scripts/test-cases/check`                  |

References beginning with `./` may use the `.ts` extension for files in the same directory or a child directory.
ESLint rejects `../` paths in imports, re-exports, type references, and direct arguments to dynamic `import()`
or mocking functions such as `vi.mock`. File locations such as `new URL('../../dist/src/index.js', import.meta.url)`
are valid.

To preserve module boundaries, `lib/` cannot depend on `#src/*`, `#test/*`, or `#scripts/*`,
and `src/` cannot depend on `#test/*` or `#scripts/*`. The rules apply to static imports,
re-exports, type references, and direct paths in dynamic imports and mocks.
The check does not trace references through variables or evaluate strings constructed at runtime.

`#src` and `#lib` resolve to source files during development and to JavaScript in `dist/` in production.
`#test` and `#scripts` always resolve to TypeScript sources.
See [Imports and runtime resolution](./architecture.md#imports-and-runtime-resolution)
for the conditions used by each command and how file placement affects resolution.

After `eslint-config-prettier` disables formatting rules from the shared configurations,
the project explicitly enables `curly` with `all`, which works with Prettier.
Prettier applies the formatting. `eslint-config-prettier` only configures ESLint.
Run `npm run lint:fix` first and then `npm run format` to apply fixes manually.
Use `npm run lint` and `npm run format:check` to verify the result.
The pre-commit hook and `npm run check` also use these tools for their respective checks.

### TSDoc conventions

When adding or changing a public or private schema, function, or method, update its TSDoc in the same change.

- Give each schema an `@example` with a value that passes validation. Show accepted input for an input schema
  and a returned value for an output schema. When required fields differ, for example between an initial request
  and a continuation, show an example of each form.
- For each function or method parameter, write `@param parameterName - description`.
  Use the name from the signature, explain how the value is used, and describe what happens if an optional value is
  omitted. Omit `@param` for functions without parameters.
- In `@returns`, explain the value the caller receives. Specify when `null`, `undefined`, or a failure result
  can occur. For asynchronous functions, describe the value the `Promise` resolves to. For `void`, say that the
  function returns no value. For `Promise<void>`, describe what finishes before the promise resolves.

For example, `getVideoInfoInputSchema` can use `{"videos":[{"video":"dQw4w9WgXcQ"}]}` in its `@example`
to show a request for one video. During review, validate examples against their schemas and check `@param`
and `@returns` against the signatures and implementations. The `tsdoc/syntax` rule in `npm run lint` checks TSDoc
syntax. Reviewers check that the required tags and their explanations are present and accurate.

## Spell checking

`cspell.jsonc` configures CSpell for `lib/`, `src/`, `test/`, `scripts/`, the README files,
handwritten documentation, and shared configuration files.
It excludes dependencies, generated files, caches, and local-only material.

`npm run spellcheck` explicitly selects the shared configuration and disables automatic discovery of personal settings.
CSpell checks English words and identifiers. Japanese prose requires separate proofreading.

Correct spelling mistakes. Add legitimate product names and technical terms to `words` in `cspell.jsonc`.
For intentionally invalid strings in tests, explain the reason in a comment and exclude only the relevant input lines
from spell checking.

## Commits and CI

Before each commit, the hook runs ESLint, Prettier, and CSpell in that order on staged code.
It runs Prettier and CSpell on formats such as Markdown, JSON, and YAML, and CSpell on TOML, shell scripts,
and Git hooks. Both staged and full spelling checks use the same shared inclusion and exclusion rules.

On pushes to `main` and pull requests targeting `main`, GitHub Actions runs `npm ci` and `npm run check`.
Run `npm run check` before committing to catch issues outside the staged files.

[Dependabot](../../.github/dependabot.yml) checks for dependency updates weekly and opens pull requests.
It groups the `@modelcontextprotocol/*` packages, including development dependencies, because their peer
dependencies require compatible versions. Other development dependencies form a separate group.
Production dependencies and GitHub Actions get individual pull requests.
The configuration excludes `@types/node` 25 and later to match the oldest supported Node.js release, version 24.
It also excludes `typescript` 7 and later until TypeDoc and typescript-eslint support them.
