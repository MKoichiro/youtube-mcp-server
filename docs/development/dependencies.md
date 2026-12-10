# Project dependencies

[日本語](./ja/dependencies.md)

Use this reference when adding or updating a dependency. It covers the packages listed directly under
`dependencies` and `devDependencies` in `package.json`. Transitive dependencies appear only where they affect
installation or compatibility.

## How to read the tables

Runtime dependencies support the running server. Development dependencies support the build, checks, tests, and
documentation generation. Each table describes what a package does and where the project uses it.
File paths are relative to the repository root.

See `package.json` for the requested versions and `package-lock.json` for the versions installed by `npm ci`.

Command names refer to `scripts` in `package.json`. For example, run `npm run typecheck` for `typecheck`
and `npm test` for `test`. “Pre-commit” means the Git pre-commit hook runs the check.

## Runtime dependencies

These packages are listed under `dependencies` in `package.json`. The commands column identifies how to start
the server or exercise the feature.

| Package                        | Role                                                                                         | Use in this project                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Commands                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `@google/genai`                | Official Gemini API SDK                                                                      | `src/gemini/createGeminiClient.ts` creates the client with an explicit key, endpoint, and API version `v1`, so the SDK's own environment variables such as `GEMINI_API_KEY` do not apply. Creating the client removes `GOOGLE_GENAI_DEBUG` from the environment.                                                                                                                                                                                                                                                 | `test`                                   |
| `@googleapis/youtube`          | Official YouTube Data API v3 client                                                          | `src/youtubeDataApi/createYoutubeClient.ts` configures the API key. `src/youtubeDataApi/videoInfo/fetchVideos.ts` requests video information. The SDK handles query encoding and HTTP. During login, `src/auth/login/fetchLoginChannel.ts` uses `channels.list(mine=true)` to identify the authorized channel by its ID and display name (`test`).                                                                                                                                                               | `start`, `dev`, `start:http`, `dev:http` |
| `@modelcontextprotocol/server` | MCP server construction and protocol handling                                                | `src/server/createMcpServer.ts` creates the server. The stdio and HTTP handlers are in `src/transport/`. `src/tools/getVideoInfo/registerGetVideoInfo.ts` registers the tool with its input and output validation.                                                                                                                                                                                                                                                                                               | `start`, `dev`, `start:http`, `dev:http` |
| `@modelcontextprotocol/node`   | Adapts Node.js HTTP to the Web Request and Response interfaces used by the MCP SDK           | `src/transport/http.ts` uses `toNodeHandler`, checks Host and Origin, and passes the request body limit and disconnect signal to the SDK.                                                                                                                                                                                                                                                                                                                                                                        | `start:http`, `dev:http`                 |
| `entities`                     | Decodes HTML character references                                                            | `src/ytDlp/transcript/formatWebVttCueText.ts` decodes character references in captions and speaker names exactly once.                                                                                                                                                                                                                                                                                                                                                                                           | `test`                                   |
| `google-auth-library`          | Google OAuth 2.0 client                                                                      | `src/auth/login/createGoogleLoginRequest.ts` generates the YouTube read-only consent URL and PKCE verifier. `src/auth/login/exchangeGoogleLoginCode.ts` exchanges the authorization code using the same client and verifier. `src/auth/login/fetchLoginChannel.ts` uses the access token to identify the channel. `src/auth/tokenRefresh/refreshGoogleAccessToken.ts` refreshes the access token and queries Google for scopes when the response omits them.                                                     | `test`                                   |
| `pino`                         | Structured JSON logging                                                                      | `lib/logger/loggerManager.ts` writes configured logs asynchronously to `stderr` and manages the destination and its shutdown.                                                                                                                                                                                                                                                                                                                                                                                    | `start`, `dev`, `start:http`, `dev:http` |
| `zod`                          | Declares data shapes and validation rules, validates and transforms values, and infers types | `src/youtubeDataApi/videoInfo/videosResponseSchema.ts` and `src/youtubeDataApi/videoInfo/videoValueSchemas.ts` validate and transform API responses. `src/tools/getVideoInfo/schema/inputSchema.ts` and `src/tools/getVideoInfo/schema/structuredContentSchema.ts` define the tool's input and output and supply their types. `src/youtubeDataApi/mapYoutubeApiError.ts` parses API error bodies, `src/logging/config.ts` validates log settings, and `src/formatValidationIssues.ts` formats validation errors. | `start`, `dev`, `start:http`, `dev:http` |

`runApplication` selects `readStdioConfig` or `readHttpConfig` for the active transport. The configuration reader
reads the API key, validates it, and trims surrounding whitespace before the key is passed to the client factory.

Playlist reads use the active channel's access token. On each request, the function returned by
`createActiveChannelClientProvider` sets that token on an `OAuth2Client` from `google-auth-library`.
It passes these credentials to `youtube` from `@googleapis/youtube` and returns the channel ID and a client
for that request. [Playlist request client factory](../../src/auth/channelAccess/createActiveChannelClientProvider.ts)

`@modelcontextprotocol/node` configures `hono` and `@hono/node-server` internally. When updating the Node adapter,
check its peer dependency requirements against the server SDK version. The application code in `src/youtubeDataApi/`
validates and transforms SDK responses and classifies errors. Node.js loads `.env` using its built-in `--env-file`
option.

`@google/genai` depends on version 10 of `google-auth-library`, so a second copy of that library, with the
`gaxios` and `gcp-metadata` versions it uses, is installed alongside the direct dependency on version 11. The SDK
also reads the key, endpoint, and API version from environment variables, and when `GOOGLE_GENAI_DEBUG` is enabled
it writes requests, including the key, to stdout. `createGeminiClient` sets those values explicitly and removes
`GOOGLE_GENAI_DEBUG` from the environment. The removal relies on the SDK reading the variable at the first request
rather than when the client is created. When updating the SDK, run the tests in `test/integration/gemini/` to
confirm that the explicit values take precedence over environment variables and that nothing is written to stdout
when `GOOGLE_GENAI_DEBUG` is set.

## Development dependencies

These packages are listed under `devDependencies` in `package.json`.

### Running and building TypeScript and testing MCP connections

| Package                           | Role                                          | Use in this project                                                                                                                                                                                                                             | Commands                                       |
| --------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `typescript`                      | Type checking and compilation to JavaScript   | `tsconfig.json` configures type checking. `tsconfig.build.json` configures JavaScript and source map output in `dist/`. `customConditions` resolves import aliases to source files.                                                             | `typecheck`, `build`                           |
| `@types/node`                     | TypeScript declarations for Node.js           | `types: ["node"]` in `tsconfig.json` loads types for built-in modules, `process`, and `Buffer`.                                                                                                                                                 | `typecheck`, `build`                           |
| `tsx`                             | Runs TypeScript files and watches for changes | Runs `src/index.ts` during development, `scripts/export-test-cases.ts` to export the case list, and `scripts/check-test-cases.ts` to verify it. `--conditions=development` selects source files. `typescript` handles type checking separately. | `dev`, `test:cases:export`, `test:cases:check` |
| `@modelcontextprotocol/client`    | Builds clients that connect to MCP servers    | `test/integration/tools/getVideoInfo/registerGetVideoInfo.test.ts` connects in memory. `test/e2e/server.test.ts` connects over stdio to a separate process. Both verify that the server exposes and executes its tools.                         | `test`, `test:watch`, `test:e2e`               |
| `@modelcontextprotocol/inspector` | Interactive MCP server inspection             | The `inspect` script in `package.json` starts `mcp-inspector` to show tool definitions and call results in the browser.                                                                                                                         | `inspect`                                      |

### Checking source code and comments

`eslint.config.mjs` combines the following packages.

| Package                            | Role                                                    | Use in this project                                                                                                                                                                                                                                                                                                     | Commands                       |
| ---------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `eslint`                           | Static analysis and automatic fixes for supported rules | Checks JavaScript configuration files and TypeScript in `lib/`, `src/`, `test/`, and `scripts/`. `no-restricted-imports` and `no-restricted-syntax` prohibit parent-relative references starting with `../`, dependencies of `lib/` on application or development code, and dependencies of `src/` on development code. | `lint`, `lint:fix`, pre-commit |
| `@eslint/js`                       | Official JavaScript rules and configurations for ESLint | `js.configs.recommended` supplies the baseline rules for both JavaScript and TypeScript.                                                                                                                                                                                                                                | `lint`, `lint:fix`, pre-commit |
| `typescript-eslint`                | TypeScript parsing and linting for ESLint               | `recommendedTypeChecked` and `projectService` use type information to detect issues such as unhandled promises.                                                                                                                                                                                                         | `lint`, `lint:fix`, pre-commit |
| `globals`                          | Lists global variables for each runtime                 | `globals.node` tells ESLint that Node.js globals such as `process` are defined.                                                                                                                                                                                                                                         | `lint`, `lint:fix`, pre-commit |
| `eslint-plugin-simple-import-sort` | Checks and fixes import grouping and order              | `simple-import-sort/imports` applies the standard group order to imports in JavaScript configuration files and TypeScript.                                                                                                                                                                                              | `lint`, `lint:fix`, pre-commit |
| `eslint-plugin-tsdoc`              | Checks TSDoc comment syntax                             | `tsdoc/syntax` checks TypeScript documentation comments. Reviewers verify that the explanations are accurate and complete.                                                                                                                                                                                              | `lint`, `lint:fix`, pre-commit |
| `eslint-config-prettier`           | Disables ESLint rules that conflict with Prettier       | Applied after the shared configurations to avoid formatting conflicts. The project then enables the compatible `curly` rule with `all`. Prettier handles the formatting itself.                                                                                                                                         | `lint`, `lint:fix`, pre-commit |

### Formatting, hooks, tests, and documentation

| Package       | Role                                                                       | Use in this project                                                                                                                                                                                                                                                                      | Commands                                             |
| ------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `prettier`    | Formats source code, configuration, and documentation                      | `prettier.config.mjs` and `.prettierignore` configure formatting, format checks, and formatting diffs.                                                                                                                                                                                   | `format`, `format:check`, `format:diff`, pre-commit  |
| `husky`       | Configures Git hooks                                                       | `prepare` enables the hooks so that Git runs `.husky/pre-commit` when committing.                                                                                                                                                                                                        | `prepare`, pre-commit                                |
| `lint-staged` | Runs commands on staged files                                              | `.husky/pre-commit` runs the ESLint, Prettier, and CSpell commands for each file type according to `lint-staged.config.mjs`.                                                                                                                                                             | Pre-commit                                           |
| `vitest`      | Runs tests with assertions and mocks                                       | `vitest.config.mjs` limits discovery to `test/**/*.test.ts` and resolves source files through `ssr.resolve.conditions`. The E2E server runs compiled JavaScript in a separate process. `scripts/check-test-cases.ts` uses `createVitest` and `collect` to collect registered test cases. | `test`, `test:watch`, `test:e2e`, `test:cases:check` |
| `typedoc`     | Generates HTML from TypeScript types, documentation comments, and Markdown | `typedoc.jsonc` selects the library, application, and test helper APIs, the README in both languages, and the English and Japanese editions of three user guides and five developer guides. TypeDoc writes the HTML to `docs/api/`.                                                      | `docs:build`                                         |
| `cspell`      | Checks the spelling of English words and identifiers                       | `cspell.jsonc` defines the shared dictionary and the inclusion and exclusion rules. Japanese proofreading is outside its scope.                                                                                                                                                          | `spellcheck`, pre-commit                             |

After installing dependencies, `npm ci` normally runs `prepare` to set up Git hooks. CI sets `HUSKY=0`
to skip hook setup and runs `npm run check`. The full check runs type checking, ESLint, format checks,
spelling checks, tests, case verification, and documentation generation in that order. The `test` script builds
the project before running the tests.

### Visualizing module dependencies

| Package              | Role                                                                                       | Use in this project                                                                                                                                                                                                                          | Commands     |
| -------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `dependency-cruiser` | Analyzes JavaScript and TypeScript module dependencies, checks rules, and renders diagrams | `scripts/generate-dependency-graphs.mjs` applies `.dependency-cruiser.mjs` and the project's `typescript` to analyze dependencies. It generates the overview and per-directory Mermaid diagrams in `.cache/dep-graph/` from the same result. | `deps:graph` |

## Dependency install scripts

`allowScripts` in `package.json` records whether npm may run each dependency's `preinstall`, `install`, and
`postinstall` scripts. Starting in npm 11.16.0, npm runs unlisted scripts and issues a warning at the end of
commands such as `npm ci`. Starting in npm 12, it skips unlisted scripts.

The project sets `false` for the following three dependencies because it can use them without their install scripts.

| Package                           | What the script does                                                                                                                                             | Why the project skips it                                                                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `@modelcontextprotocol/inspector` | When installed directly from source, installs the dependencies for each bundled client.                                                                          | When installed as a dependency, the script exits without taking action.                                                 |
| `esbuild`                         | Checks for the platform-specific executable and verifies its version. On platforms other than Windows, it replaces the JavaScript launcher with that executable. | An optional `@esbuild/*` dependency provides the executable. The JavaScript API used by `tsx` works without the script. |
| `protobufjs`                      | Warns when the dependent package specifies the `protobufjs` version in a different form. It does nothing if the package defines no `versionScheme`.              | The installed version defines no `versionScheme`, so the script does nothing.                                           |

Both `tsx` and the Inspector depend on `esbuild` indirectly. Installing with `--omit=optional` skips the
platform-specific executable, so `esbuild` cannot find it. If a future version requires its install script,
`test:cases:check` will fail during `npm run check`.

Only the token counter of `@google/genai` (`@google/genai/tokenizer`) uses `protobufjs`. The project does not
load that module.

If adding or updating a dependency produces an install script warning, run `npm install-scripts ls` to identify
the package. Inspect the script, record the decision with `npm install-scripts approve` or `npm install-scripts deny`,
and update the table.

## Updating dependencies

1. Update `package.json` and `package-lock.json`. Revise this reference for additions, removals, or changes in usage.
2. Even for version-only updates, including Dependabot pull requests, check for changes in usage or configuration.
3. Verify the usage and commands against the source code, configuration, and `package.json`.
4. Run `npm run check` and verify that the checks and documentation generation succeed.

Edit `docs/development/dependencies.md` and `docs/development/ja/dependencies.md` together. TypeDoc generates
the HTML in `docs/api/` from these files.
