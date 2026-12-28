# Testing and case management

[日本語](./ja/testing.md)

When adding or changing a test, keep its case description, its Vitest registration, and its entry in the case
catalog in sync. This guide explains how to define a case, check its registration, and export the catalog.
See [Tests in the development workflow](./workflow.md#tests) for commands and the scope of unit, integration, and E2E
tests. All file paths and commands in this guide are relative to the repository root.

## Imports and test runtime conditions

Use `#src` and `#lib` to import production code, `#test` for case definitions and test helpers,
and `#scripts` for development scripts. Omit file extensions from aliases.
For example, the unit test for message formatting uses the following imports.

```ts
import { formatMessage } from '#lib/message'
import { caseTitle } from '#test/cases/helpers'
import { messageSuite } from '#test/cases/unit/lib/message'
```

References starting with `./` can point to files in the same directory or a child directory.
Use the same aliases for mock targets in `vi.mock` so they match the modules loaded by production code.
Module references beginning with `../` are prohibited. Relative file locations passed to `new URL()` are valid.

Vitest enables the `development` condition in `ssr.resolve.conditions` so `#src` and `#lib` resolve to source files.
Unit and integration tests and test registration collection can run without a compiled `dist/` directory.
Logging integration tests pass `--conditions=development` to their Node.js child processes to run source files.

E2E server subprocesses run without the development condition. They resolve `#src` and `#lib` to JavaScript in `dist/`.
Preloading a TypeScript fixture with `--import` still uses compiled production code.
`#test` and `#scripts` always point to sources, so E2E setup code can use the same aliases.
`npm test` and `npm run test:e2e` build the server before running E2E tests.
`npm run test:watch` runs unit and integration tests.

In the video retrieval E2E tests, the parent process starts a local HTTP server.
In the child process, [startStdioServer.ts](../../test/fixtures/startStdioServer.ts) imports the compiled
`runApplication` from `#src/runtime/runApplication` and passes it a factory for clients that connect to that server.
The factory sets the SDK's public `rootUrl` option and uses the production SDK networking implementation.
Production code handles API key validation, tool registration, the stdio connection, and shutdown.
For retrieval over HTTP, [httpBootstrap.ts](../../test/fixtures/httpBootstrap.ts) selects the HTTP transport
and passes the test client factory to the compiled `runApplication` to exercise the same retrieval path.

[youtubeVideoHttpServer.ts](../../test/fixtures/youtubeVideoHttpServer.ts) serves the standard video responses.
For requests with `hl` set to `ja`, it puts a translation in `snippet.localized`.
For other requests, it puts content in the default language there.
[concurrentYoutubeHttpServer.ts](../../test/fixtures/concurrentYoutubeHttpServer.ts) waits for two requests
before responding, so the tests can check that requests overlap and retain separate log contexts.
Both fixtures respond to actual HTTP requests using the original `globalThis.fetch`.

Separate tests run `dist/src/index.js` directly to check the standard CLI entry point.
They cover configuration errors and, with a dummy API key, successful startup, listing tools, and shutdown.
The successful startup test lists tools without requesting video data or contacting YouTube.
HTTP tests use `dist/src/index.js --transport http` to check transport selection, invalid arguments, and HTTP settings.

New tests need stable IDs and matching case definitions. Existing tests cover the following aspects of HTTP operation.

| Test file                                         | What it verifies                                                                                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/unit/config.test.ts`                        | API key handling, ignoring HTTP settings for stdio, and validating and converting the port and hostname list                                              |
| `test/unit/runtime/processShutdown.test.ts`       | Shared shutdown reasons, deadlines, repeated shutdown requests, and waiting for cleanup and logging to finish                                             |
| `test/integration/runtime/runHttpServer.test.ts`  | Shutdown during HTTP startup and cleanup of the handle returned after startup                                                                             |
| `test/unit/server/lifecycle.test.ts`              | Explicit close and SDK `onclose`, repeated shutdown, and waiting for tool cleanup                                                                         |
| `test/integration/server/createMcpServer.test.ts` | Shared tool registration and creating and stopping separate server instances                                                                              |
| `test/integration/transport/http.test.ts`         | Host, Origin, path, and body limits over HTTP, old and new protocol versions, isolating a client disconnect from other requests, and startup cancellation |
| `test/e2e/http.test.ts`                           | Starting HTTP from the shared CLI, listing tools, tool inputs and outputs, invalid configuration and arguments                                            |
| `test/e2e/httpShutdown.test.ts`                   | SIGINT and SIGTERM in child processes, preserving exit codes, cancelling active requests, and the shutdown deadline                                       |

Transport integration tests pass `port: 0` to `startHttpServer` as an internal setting and use the returned
`HttpServerHandle.port` to find the actual listening port. This avoids port collisions in tests.
The environment variable still rejects `HTTP_PORT=0`.
Close child processes, HTTP connections, and fixtures at the end of each test.
Wait for cleanup to finish before continuing. A fixed delay alone cannot establish that cleanup completed.
These automated checks exercise local connections. Connectivity through the live YouTube API, Inspector,
or an external proxy requires a separate check.

[test/integration/config/eslint.test.ts](../../test/integration/config/eslint.test.ts) checks ESLint's dependency
direction and syntax restrictions. It loads the real `eslint.config.mjs` and passes source text and virtual file
paths to `ESLint.lintText`. It covers the forbidden directions for `lib/` and `src/`, valid references,
and the existing ban on `../`. This test checks reference rules.
`npm run lint` runs checks that require type information.

## Playlist management tests

The v1.2.0 tests below cover selecting individual playlist entries, editing or deleting an owned playlist,
and listing a channel's public playlists. The linked tests exercise the named implementation using local fixtures.

| Tool                          | What the test verifies                                                                                                                                                                                                                                                                  | Test for the implementation                                                                                                                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list-playlist-items`         | Search all pages for each video. Repeated occurrences keep distinct `playlistItemId` values and one-based positions.                                                                                                                                                                    | [listMatchingPlaylistItems](../../test/integration/tools/listPlaylistItems/listMatchingPlaylistItems.test.ts)                                                                                                                 |
| `remove-videos-from-playlist` | Remove the selected entries after a reorder. If the second deletion loses its response, report the first as removed, the second as unconfirmed, and the remaining entries as not executed.                                                                                              | [handleRemoveVideosFromPlaylist](../../test/integration/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist.test.ts)                                                                                                |
| `update-playlist`             | Check the SDK request body and write count for edits to originals and translations. When clearing a description or exchanging an original and a translation, check that an omitted empty description is accepted only when the other expected text and languages are present and match. | [updatePlaylist](../../test/integration/youtubeDataApi/playlists/updatePlaylist.test.ts), [matchesPlaylistUpdateText](../../test/unit/youtubeDataApi/playlists/matchesPlaylistUpdateText.test.ts)                             |
| `delete-playlist`             | Delete only the specified ID when two playlists share a title. An ownership failure sends no DELETE, and a lost deletion response does not trigger a second request.                                                                                                                    | [handleDeletePlaylist](../../test/integration/tools/deletePlaylist/handleDeletePlaylist.test.ts)                                                                                                                              |
| `list-channel-playlists`      | Use the API key to list public playlists. Distinguish an empty intermediate page from the end of the list. An unknown handle returns error `3235`.                                                                                                                                      | [handleListChannelPlaylists](../../test/integration/tools/listChannelPlaylists/handleListChannelPlaylists.test.ts), [fetchChannelIdForHandle](../../test/integration/youtubeDataApi/channels/fetchChannelIdForHandle.test.ts) |

The [playlist management E2E test](../../test/e2e/playlistManagement.test.ts) runs the compiled server over stdio
and HTTP with protocol versions `2025-11-25` and `2026-07-28`.
A local YouTube fixture records the requests so the test can check which writes reached it and what the MCP client
received after a write failed.

Live checks on December 4 and 5, 2026 also used independent reads to verify the selected entries after removal,
the surviving playlist after deletion, and the original and translated descriptions after changing visibility to unlisted.
With a read-only grant, the server could list owned playlists and all three management tools returned `3233`
before sending any request to the YouTube Data API.
The SDK integration test verifies that changing visibility retains an enabled podcast setting.
That case remains unverified on YouTube because the API rejected the cover image needed to set up the test playlist.

## Comment and playlist move tests

The [OAuth provider tests](../../test/integration/auth/channelAccess/createActiveChannelClientProvider.test.ts)
check the comment scope after a token refresh and when the selected channel changes.
The [registered comment tool tests](../../test/integration/tools/commentPagination/registerCommentListings.test.ts)
follow a parent ID into replies and resume the two listings independently.
The [move handler tests](../../test/integration/tools/movePlaylistItem/handleMovePlaylistItem.test.ts) check which
entry reached YouTube and how a change in selection, a manual-order rejection or a lost response affects the result.

The [E2E tests](../../test/e2e/commentListingsAndMove.test.ts) run both scenarios over stdio, stateful HTTP
(`2025-11-25`) and stateless HTTP (`2026-07-28`). Local fixtures exercise a filtered empty page with a continuation,
a final empty page, disabled comments and a channel switch while reading. The fixture's request log also shows zero
updates for an out-of-range move and exactly one for each dispatched move, including a lost response or cancellation.

### Live checks on December 7, 2026

- Both WSL2 and Windows listed 14 tools. The WSL2 credential store was locked (`3203`), so the authenticated checks
  used the linked Windows channel. Two public videos and a channel listing yielded the expected parent IDs.
  Reply pages, a reply by the video's channel, an empty final page and disabled comments (`3013`) were checked.
- For chronological pages of 20 and 100 parents, IDs, order, text and like counts matched YouTube's API.
  In relevance order the comparison used the same OAuth viewer, and all 100 positions and viewer ratings matched.
  Inspector CLI 2.16.0 returned the expected order and full text at both sizes, including a comment of 856 characters
  and eight multiline comments in the 100-row page.
- A private test playlist contained A, B and a second occurrence of A. Moving the second A to positions 1, 3 and 3
  returned `moved` each time. Position 4 returned `notExecuted` with `3311`. Reads after each call confirmed all
  three entries and the relative order of the other two. The test playlist was deleted after verification.

Live coverage still excludes a comment known to have been rated by the viewer, unlisted and members-only videos,
held replies, and a playlist with non-manual ordering. Interactive chat display limits also remain unverified.
The local E2E tests cover the manual-order rejection, a lost write response and the request count after dispatch.

## Comment write tests

Automated tests count preflight reads separately from writes and use no real accounts.

| Test                                                                                                  | What it checks                                                                                                                     |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Connected channels](../../test/unit/tools/listConnectedChannels/handleListConnectedChannels.test.ts) | Empty store, batches of 50, missing names, partial failure and the final store read.                                               |
| [Preparation](../../test/integration/tools/commentWrite/prepareCommentWrite.test.ts)                  | Selected channel, thread and comment membership, ownership and permissions. A failed check prevents all writes.                    |
| [Dispatch and response](../../test/integration/youtubeDataApi/comments/sendCommentWrite.test.ts)      | Zero writes after a last-minute switch, one on rejection or lost response, no retries or automatic reads after deletion.           |
| [Server](../../test/integration/server/createMcpServer.test.ts)                                       | All 26 names in order and annotations before linking, published schemas, actual input validation and cancellation during shutdown. |

The [built-server tests](../../test/e2e/commentWrites.test.ts) run two scenarios over stdio and both versions of
Streamable HTTP (`2025-11-25` and `2026-07-28`) with
[synthetic Google responses](../../test/fixtures/commentWriteE2eGoogle.ts).

1. Post with the selected channel and reply using IDs from the parent listing. Verify that the held reply is
   absent from the public list. Use the creation IDs to edit and delete the reply and the parent.
2. Simulate a partial title lookup, channel switches before and during a call, another author, rejection,
   lost response and cancellation. Compare `isError`, structured content and JSON text. After exit, verify
   request counts and check logs for leaked text, returned originals, credentials and private exception markers.

### Live acceptance procedure

Use only approved identities, videos, text and deletion targets. Record the date, commit and transport.
Use aliases for channels and videos. Keep credentials and other users' text out of the record.

1. Check the IDs, titles and selection for two channels. Switch in the terminal and send the old ID.
   Expect `3237` and zero writes.
2. Post on the other channel's test video and answer a question on your own. Check the author, target, new IDs,
   original text, visibility and separate counts for preflight requests and writes.
3. Edit and delete a parent and a reply. Check IDs after edits on another device, whitespace, line breaks and the
   deletion HTTP status. Even the video owner should receive `3602` for another author's post, which should remain.
4. Distinguish a refused submission from a created but held comment. Check that held comments stay off public lists.
5. Create a separate parent with a reply by another test identity. Delete only the parent. Compare the UI and API
   for both channels before and after deletion. A hidden reply alone does not establish deletion. Follow-up
   reads belong to the test.

Test posts and replies on members-only videos by channel when available. Record reasons for untested conditions.

## Subtitle listing and transcript tests

Automated tests for `list-video-subtitles` and `get-video-transcript` run without live YouTube access.
Fixed responses reproduce cases such as uploader subtitles with no supported format.

| Scope                                                                                                                                                                       | What to check                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Selection](../../test/unit/tools/getVideoTranscript/decideSubtitleSelection.test.ts) and [retrieval](../../test/unit/tools/getVideoTranscript/fetchVideoSubtitles.test.ts) | Language order, region and script, type, availability, incomplete information, audio language lookup counts and download failure.                                              |
| [In-memory MCP](../../test/integration/tools/registerVideoSubtitles.test.ts)                                                                                                | With fixed command and API responses, compare JSON and error flags for listings, transcripts and `3119`. Check timestamps, reassembly, cancellation, cleanup and log contents. |
| [stdio and HTTP](../../test/e2e/http.test.ts)                                                                                                                               | Check the built server's tool definitions, invalid video references, mixed first-page and continuation fields, and invalid cursors.                                            |

For live checks, use a public video, a Short and a processed livestream archive without a linked Google account.
Compare the list with the actual metadata, keeping uploader translations and excluding automatic translations.
Request transcripts with the video alone and with language and type preferences.
Check the language, type and timestamps through the last page. Compare the full list returned on `3119`.
Stage logs should show no text download on listings or `3119` and no external calls for subsequent pages.
Record external failures separately from retries.

## Video analysis tests

This section maps the tests to the implementation of `analyze-video`, added in v1.4.0.
Automated tests send no requests to the Gemini Developer API. Gemini responses come from an analyzer that the test
supplies, or from a local fake API.

| Behavior checked                                                                                            | Tests                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estimating the length one call can analyze, resolving the range, and handling a remainder under 2 seconds   | [analysisLimits](../../test/unit/tools/analyzeVideo/analysisLimits.test.ts), [resolveAnalysisRange](../../test/unit/tools/analyzeVideo/resolveAnalysisRange.test.ts) |
| Not calling Gemini without a key or with an invalid range, the time limit, and cancellation                 | [handleAnalyzeVideo](../../test/unit/tools/analyzeVideo/handleAnalyzeVideo.test.ts)                                                                                  |
| Creating the analyzer once at startup, only when a key is set                                               | [runApplication](../../test/unit/runtime/runApplication.test.ts)                                                                                                     |
| The request body that the SDK sends                                                                         | [buildAnalysisRequest](../../test/integration/gemini/buildAnalysisRequest.test.ts)                                                                                   |
| Validating the response, the answer, and the evidence times, and reading token counts                       | [parseAnalysisResponse](../../test/unit/gemini/parseAnalysisResponse.test.ts), [readAnalysisUsage](../../test/unit/gemini/readAnalysisUsage.test.ts)                 |
| Classifying by HTTP status and reason, and keeping the body and the key out of the logged cause             | [classifyGeminiError](../../test/integration/gemini/classifyGeminiError.test.ts)                                                                                     |
| Fixing the key, endpoint, and API version, and disabling the SDK's debug output                             | [createGeminiClient](../../test/integration/gemini/createGeminiClient.test.ts)                                                                                       |
| Sending without retries, logging token counts on completion, and keeping the key and bodies out of the logs | [createGeminiVideoAnalyzer](../../test/integration/gemini/createGeminiVideoAnalyzer.test.ts)                                                                         |
| The published tool definition, input validation, and passing on cancellation                                | [registerAnalyzeVideo](../../test/integration/tools/analyzeVideo/registerAnalyzeVideo.test.ts)                                                                       |

The [end-to-end test](../../test/e2e/analyzeVideo.test.ts) starts the built server as a child process and calls it
over stdio, stateful HTTP (`2025-11-25`), and stateless HTTP (`2026-07-28`).
[geminiHttpServer.ts](../../test/fixtures/geminiHttpServer.ts) is a local HTTP server that acts as the Gemini endpoint and
records the requests it receives. [geminiAnalyzerFactory.ts](../../test/fixtures/geminiAnalyzerFactory.ts) passes
`runApplication` in the child process an analyzer factory that uses this endpoint. If a key reaches the child process
without a fake API URL, the factory throws and startup stops, so tests never send requests to the real Gemini.
The end-to-end cases check the tool list and `3401` without a key, analyzing in two calls by continuing from the
returned range, failures before Gemini is called, classifying HTTP 401, 429, and 500 without retrying, and aborting
the Gemini request when the client cancels.

### Measurements and acceptance on December 11, 2026

With the real Gemini API, we measured token counts for each media resolution and `fps`, response times, evidence
times, and error responses for `gemini-3.5-flash-lite` and `gemini-4-hydrogen`. These results set the default
model, the estimates and limit for the length one call can analyze, the removal of `ultra_high`, and the error
classification.

We then called `analyze-video` with the default model and a paid-tier key over Streamable HTTP and stdio, from a
script that uses the `Client` of the official TypeScript MCP SDK.

- For all 8 questions in the question set, the evidence scenes overlapped the expected scenes.
  When a long lecture was analyzed in 4 calls, each `analyzedRange` ended where the next call started.
- Analyzing 900 seconds with the default settings used about 0.5% more input tokens than estimated.
  Settings with `fps` above 1 used 2–7% more.
- We confirmed `2001`, `2003`, `3005`, `3401`, `3402`, `3405`, and `3406`, and that MCP SDK input validation rejects
  `ultra_high`. `3005` and `3401` returned without calling Gemini, and `get-video-info` succeeded without a key and
  with an invalid key.
- Cancelling after 5 seconds recorded `outcome: cancelled` on both `tool.completed` and `gemini.analysis.completed`.
- For two videos whose length YouTube reports 1 second longer than the player shows, Gemini rejected a range starting
  in the last second with 400. After the change that includes a remainder under 2 seconds in the same range, a range
  that used to leave only the last second for a following call was analyzed to the end of the video in one call over
  stdio.

The following conditions were not checked against the real services:

- Unlisted videos.
- A time-out (`3407`) with the real API. The time-limit logic is covered by automated tests.
- The request limit (`3404`) with a paid-tier key. The free-tier daily limit was reached during the measurements.
- MCP clients other than the acceptance script.

## Public search tests

Automated tests for `search-youtube` use fixed responses. Live checks cover acceptance of the search criteria,
pagination and handing a video ID to another tool. The actual results can change between runs.

| Behavior checked                                                                                      | Tests                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First-page criteria, target inference, restoring or rejecting a continuation                          | [resolveSearchPageRequest](../../test/unit/tools/searchYoutube/resolveSearchPageRequest.test.ts), [searchCursorCodec](../../test/unit/tools/searchYoutube/searchCursorCodec.test.ts) |
| Mixed resource types, missing fields, unidentified items, outgoing requests and quota errors          | [parseSearchResponse](../../test/unit/youtubeDataApi/search/parseSearchResponse.test.ts), [fetchSearchPage](../../test/integration/youtubeDataApi/search/fetchSearchPage.test.ts)    |
| A single handle lookup across pages, an empty intermediate page, cancellation during lookup or search | [handleSearchYoutube](../../test/integration/tools/searchYoutube/handleSearchYoutube.test.ts)                                                                                        |
| Public schemas, the read-only annotation, SDK input errors and tool errors `2014` and `2015`          | [registerSearchYoutube](../../test/integration/tools/searchYoutube/registerSearchYoutube.test.ts)                                                                                    |

The [end-to-end test](../../test/e2e/searchYoutube.test.ts) runs the built server over stdio and Streamable HTTP.
For both MCP `2025-11-25` and `2026-07-28` on each transport, it compares `structuredContent` with the JSON in
`content[0].text` on the first and next pages. Only the subsequent `get-video-info` call with the selected video's
`id` requests video metadata.

### Live acceptance on December 14, 2026

At 21:17 JST, we tested the v1.6.0 development build with public search registered on top of `76d6efe` using
Node.js 24.22.3 on WSL2. A TypeScript MCP SDK client connected to `dist/src/index.js` over stdio (MCP `2026-07-28`).
The server used only its YouTube API key, without Google account authorization.

| Input and operation                                                           | Observed result                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set `q` to “京都散歩”, then pass only `cursor`                                | 49 videos and 1 channel on the first page, 48 videos and 2 channels on the next. Types, IDs and URLs matched. One video ID from the second page matched the result of `get-video-info`. |
| Set only `order` to `date`                                                    | 50 videos                                                                                                                                                                               |
| Set `channel` to `https://www.youtube.com/@YouTube` and `eventType` to `live` | After resolving the handle, the search used the channel ID and live filter. It succeeded with no results and no next page.                                                              |
| Set `location` to `34.9858,135.7588` and `locationRadius` to `5km`            | 50 videos                                                                                                                                                                               |

The outgoing HTTP requests included five calls to `search.list`, one to `channels.list` and one to `videos.list`.
Automated tests covered mixed pages including playlists, missing response fields, quota errors and search over HTTP.

## Channel detail and subscription tests

[Individual registration tests](../../test/integration/tools/registerChannelSubscriptions.test.ts) register one
tool at a time and verify that SDK input rejection precedes authorization and network access.
Valid calls exercise API-key and read access, the final selection check and agreement between structured data and JSON text.

The [built-server tests](../../test/e2e/channelSubscriptions.test.ts) use MCP `2025-11-25` and `2026-07-28`
over both stdio and Streamable HTTP. The [Google fixture](../../test/fixtures/channelSubscriptionsGoogle.ts) gives
personal and work channels different subscriptions. The client follows search results to channel details,
switches subscribers, continues a listing, checks subscriptions and tries a cursor from the previous selection.
Failure cases distinguish normal misses, partial results and errors without a body.
Canceling a handle lookup and the second page of a targeted check must stop further requests.
The tests also check that inputs and credentials stay out of logs.

### Live subscription checks

Select two linked channels with known differences without changing their subscriptions. Follow a small page in
each of the three orders. Compare both destination and subscription IDs from individual and batch checks.
On December 20, 2026, the Windows check found 25 subscribed and 25 unsubscribed destinations in a batch of 50.
Selection changes were confined to memory.

With more than 1,000 subscriptions, verify the reported total, the last available page and a targeted lookup for
a known subscription outside the listing. We had no such live channel, so these behaviors remain unverified on YouTube.
The [listing test](../../test/integration/tools/listMySubscriptions/handleListMySubscriptions.test.ts)
simulates a total of 1,500 with a last page ending at 1,000.
The [check test](../../test/integration/tools/checkMySubscriptions/handleCheckMySubscriptions.test.ts)
verifies a subscription outside the visible list by querying the destination directly.

## Defining test cases

Keep the names, conditions, and expected behavior for one test file in a single case definition file.
Keep inputs, values used in assertions, mocks, and test logic in the corresponding `*.test.ts`.
Under `test/cases/`, mirror the layout of the tests. For example, the definitions for `test/unit/lib/message.test.ts`
belong in [test/cases/unit/lib/message.ts](../../test/cases/unit/lib/message.ts).

| Suite       | Individual case definitions | Suite catalog                                                |
| ----------- | --------------------------- | ------------------------------------------------------------ |
| Unit        | `test/cases/unit/`          | [test/cases/unit.ts](../../test/cases/unit.ts)               |
| Integration | `test/cases/integration/`   | [test/cases/integration.ts](../../test/cases/integration.ts) |
| E2E         | `test/cases/e2e/`           | [test/cases/e2e.ts](../../test/cases/e2e.ts)                 |

Each definition file exports a `CaseSuite` with `testFile` and `cases`.
Set `testFile` to the path of the corresponding `*.test.ts`.
Use `as const satisfies CaseSuite` to check the structure while preserving the literal types of case and pattern names.
Definition files import only shared types and can be loaded independently of Vitest, test files, and production code.

Each case has a stable `id` and an English `title`, `condition`, and `expectedResult`.
`expectedResult` describes the expected behavior in words. The test supplies a separate expected value for `expect`.
A regular test imports its own definition file and uses `caseTitle` to include the stable ID in the test output.

For example, `messageSuite.cases.repeatedParameters` has the ID `unit.message.repeatedParameters`.
`caseTitle` formats the ID and `title` as `[stable ID] title`, and the test passes that string to `it`.
This case calls `formatMessage` to check that repeated variables expand, unspecified variables remain in the text,
and text without variables is preserved. The definition records those conditions and behaviors.
The test contains the actual input strings and expected values for comparison.

For `it.each`, put the shared description on the case group and pattern-specific descriptions in `patterns`.
`caseRows` joins the definitions to executable test data by key and detects missing or extra pattern keys.
Preserve the keys when changing descriptions or display order to keep the IDs stable.
When moving a test to another file, move its definition, keep the ID, and update `testFile` to the new path.
See [message.test.ts](../../test/unit/lib/message.test.ts) and its case definition for an example.
[vitest.config.mjs](../../vitest.config.mjs) disables truncation of `it.each` names so the complete ID and title
appear in test results.

Each suite catalog imports its definition files explicitly. The order of entries in the catalog object determines
the order of the exported list. When adding a test file, create its definition file
and register it in the suite catalog.
[test/cases/index.ts](../../test/cases/index.ts) collects all suites.
`listCases` in [helpers.ts](../../test/cases/helpers.ts) returns a list of descriptions for individual patterns
without starting the tests. Catalog export, registration checks, translation, and the full-catalog tests in
`catalog.test.ts` and `render.test.ts` all use this entry point. Those two tests still import their own case
descriptions from their respective files and use `testCases` for the full dataset they check.
Review the descriptions against the assertions whenever a test changes.

## Checking case definitions against registered tests

The following command compares the IDs in the case definitions with the IDs and file locations registered by Vitest.
It checks for missing cases and verifies each `it.each` pattern by its stable ID.

```bash
npm run test:cases:check
```

The command takes no additional arguments or options and checks unit, integration, and E2E tests.
It passes `--conditions=development` to tsx so the script and the tests it collects load source files.
A test without an ID, an undefined or unregistered ID, a duplicate, or a mismatch in file location produces
a diagnostic and exit code 1. Collection errors and an empty registration list also fail the check.
When all registrations match, the command prints the count and exits with code 0.

Vitest evaluates imports, files listed in `setupFiles`, and registration code such as `describe`.
It skips assertion callbacks passed to `it` and setup or teardown callbacks registered in hooks such as
`beforeAll` and `beforeEach`. The check includes cases marked `skip` or `todo` and rejects `.only`,
which would limit execution to selected tests. The `[stable ID]` prefix on test names is a project convention.
[check-test-cases.ts](../../scripts/check-test-cases.ts) collects the registered tests.
`checkCaseRegistrations` in [check.ts](../../scripts/test-cases/check.ts) compares them with the definitions.

`npm run check` includes this registration check both locally and in CI. Run `npm test` to check the assertions,
and review the tests to confirm that the descriptions match what they actually verify.

## Exporting the case catalog

Run the following command at the repository root to generate English Markdown tables and CSV files from the case
definitions. The export runs independently of the tests and the MCP server.

```bash
npm run test:cases:export
```

The command writes to `.cache/test-cases/en/` in the repository and takes no additional arguments or options.
It passes `--conditions=development` to tsx to use development module resolution.

| Suite       | Markdown         | CSV               |
| ----------- | ---------------- | ----------------- |
| Unit        | `unit.md`        | `unit.csv`        |
| Integration | `integration.md` | `integration.csv` |
| E2E         | `e2e.md`         | `e2e.csv`         |

Both formats use the same five columns, `ID`, `Name`, `Condition`, `Expected result`, and `Test file`.
Each regular case gets one row and each parameterized case gets one row per pattern, in definition order.
`Expected result` describes the behavior the test should verify. The export contains no test outcomes.

The command creates the output directories as needed and overwrites the six named files,
leaving other files there intact. Git and Prettier ignore the generated files.
To make a correction, edit the definitions in `test/cases/` and regenerate the catalog.
The files contain no timestamps, so the same definitions produce the same output.
Japanese translation is a separate step.
