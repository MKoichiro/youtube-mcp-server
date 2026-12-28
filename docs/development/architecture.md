# Architecture, errors, and logging

[日本語](./ja/architecture.md)

This guide covers the current implementation for developers who add or change features. It describes how the application
uses the shared library, represents results, creates errors, and writes logs. For installation and startup, see the
[README](../../README.md). To interpret a tool's error response, see [Error codes and recovery](../guides/errors.md).
To interpret log output, see the [logging guide](./logging.md). File paths are relative to the repository root.
The examples use the import aliases available in the project's source files.

## Directories and responsibilities

The `lib/` directory contains reusable code. The application in `src/` imports that code and supplies its configuration
and definitions as arguments. This keeps the shared library independent of the application's YouTube error names and
environment variable names. Both directories belong to one npm package and can be referenced through the `#lib` and
`#src` import aliases.

Configuration lives with the feature that uses it. `src/config.ts` handles the YouTube and Gemini API keys, the
Gemini model name, and HTTP settings, and `src/logging/config.ts` handles logging settings.
`src/runtime/processShutdown.ts` defines the default exit code for each shutdown reason, determines the final exit
code, and enforces a shared one-second shutdown deadline.
`runApplication` prepares the configuration and client, registers signal handlers, and starts the selected transport.
`src/formatValidationIssues.ts` converts Zod validation issues into the paths and details the application displays.

| File                                                       | Responsibility                                                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `lib/message.ts`                                           | Expand named placeholders and define the shared `MessageParams` type                                                  |
| `lib/result/index.ts`                                      | Define the generic `Result<T, E>` and wrap existing success or failure values                                         |
| `lib/errors/createAppErrorClass.ts`                        | Build an error class from error definitions that retains the message, cause, and creation site                        |
| `lib/logger/index.ts` and `types.ts`                       | Generate methods from the log levels, define logger types, and capture the call site and stack                        |
| `lib/logger/loggerManager.ts`                              | Initialize Pino and its stderr destination, manage shutdown, and apply redaction                                      |
| `lib/logger/redactLogLine.ts`                              | Redact configured values from JSON string values                                                                      |
| `lib/logger/summarizeCause.ts`                             | Summarize a cause using only its name, code, and value type                                                           |
| `lib/text/truncateText.ts`                                 | Truncate text at grapheme cluster boundaries                                                                          |
| `src/logging/config.ts`                                    | Define log levels, validate environment settings with Zod, and provide server information and output settings         |
| `src/logging/index.ts`                                     | Assemble the shared logger and propagate asynchronous context for each tool call                                      |
| `src/logging/formatRecord.ts`                              | Select and format the log message and output fields                                                                   |
| `src/errors/errorConfigs.ts`                               | Define each error's code, recommended log level, message template, and name constant                                  |
| `src/errors/index.ts`                                      | Export the application's `AppError` class, argument types for each error, and error name constants and types          |
| `src/result/index.ts`                                      | Export the application's `Result<T>`, `success`, and `failure`                                                        |
| `src/formatValidationIssues.ts`                            | Convert Zod issues into a list of display paths and descriptions                                                      |
| `src/serverInfo.ts`                                        | Provide the server name and version for MCP and logging                                                               |
| `src/videoId.ts`                                           | Validate and normalize video URLs and IDs, and share the ID pattern between input and API response validation         |
| `src/tools/registerTools.ts`                               | Register all tools and create the shared `runTool` and the function that waits for active calls to finish             |
| `src/tools/runTool.ts`                                     | Check for cancellation, log and track each tool execution, and convert the result into an MCP response                |
| `src/tools/getVideoInfo/registerGetVideoInfo.ts`           | Define `get-video-info` and register it with the shared `runTool`                                                     |
| `src/tools/getVideoInfo/handleGetVideoInfo.ts`             | Normalize inputs, fetch videos in batches, assemble the results, and return a `Result`                                |
| `src/tools/getVideoInfo/schema/inputSchema.ts`             | Define the input schema, minimum and maximum counts, option defaults, and input types                                 |
| `src/tools/getVideoInfo/schema/structuredContentSchema.ts` | Define the output schema for video information and the results array, and the `VideoInfo` and `VideoResultItem` types |
| `src/tools/getVideoInfo/resolveVideoOptions.ts`            | Resolve options for one input using its individual settings, shared settings, and defaults                            |
| `src/tools/getVideoInfo/createVideosRequest.ts`            | Build a `VideosRequest` for one fetch from the video IDs and resolved options                                         |
| `src/tools/getVideoInfo/buildVideoResultItems.ts`          | Assemble results while preserving input order, count, and duplicates                                                  |
| `src/tools/getVideoInfo/projectVideoInfo.ts`               | Apply the input options to internal video metadata to produce the public video information                            |
| `src/youtubeDataApi/createYoutubeClient.ts`                | Create the SDK client with the API key                                                                                |
| `src/youtubeDataApi/videoInfo/fetchVideos.ts`              | Fetch and validate one `videos.list` response and record videos with invalid fields                                   |
| `src/youtubeDataApi/videoInfo/createVideosListParams.ts`   | Build the `videos.list` parameters from the video IDs and preferred language                                          |
| `src/youtubeDataApi/requestYoutubeApi.ts`                  | Make one API request for any supported method, handle deadlines and cancellation, read the body, and clean up         |
| `src/youtubeDataApi/mapYoutubeApiError.ts`                 | Map unsuccessful HTTP responses to public errors                                                                      |
| `src/youtubeDataApi/videoInfo/videosResponseSchema.ts`     | Validate the API response structure, video IDs, and fields of each video                                              |
| `src/youtubeDataApi/videoInfo/videoValueSchemas.ts`        | Validate and convert dates, thumbnails, and durations                                                                 |
| `src/youtubeDataApi/videoInfo/parseVideosResponse.ts`      | Match results to requested IDs, validate each video, and convert it to video metadata                                 |
| `src/youtubeDataApi/videoInfo/types.ts`                    | Define YouTube-related types such as `VideoMetadata`                                                                  |
| `src/index.ts`                                             | Validate the CLI option `--transport stdio\|http` and call the corresponding startup function                         |
| `src/config.ts`                                            | Validate environment variables for each transport and return startup settings as a `Result`                           |
| `src/server/createMcpServer.ts`                            | Create the MCP instance, register the shared tools, and register the instance for shutdown                            |
| `src/server/lifecycle.ts`                                  | Track MCP connection closure and cleanup of active tool calls                                                         |
| `src/runtime/processShutdown.ts`                           | Manage the process shutdown reason, exit code, deadline, cleanup, and logging shutdown                                |
| `src/runtime/createDuplicateErrorCheck.ts`                 | Detect duplicate notifications of the same `Error` from the transport and server                                      |
| `src/runtime/runApplication.ts`                            | Prepare the configuration and client, register signal handlers, and select the startup procedure                      |
| `src/transport/stdio.ts`                                   | Connect through the SDK's `serveStdio` and notify the startup function on EOF                                         |
| `src/transport/http.ts`                                    | Listen on the loopback interface, check Host, Origin, and path, connect to the SDK, and close HTTP resources          |
| `src/runtime/runHttpServer.ts`                             | Start the HTTP listener and manage HTTP-specific cleanup                                                              |
| `src/runtime/runStdioServer.ts`                            | Start stdio, report failures, and manage stdio-specific cleanup                                                       |

`src/index.ts` uses the Node.js `parseArgs` function to check the startup arguments. It selects stdio when
`--transport` is omitted or set to `stdio`, and HTTP when set to `http`, then calls `runApplication`. An unknown
option, extra positional argument, or invalid value stops startup before server creation. The CLI writes a fixed usage
message to `stderr` and exits. This path uses the deadline and logging shutdown from `createProcessShutdown` and skips
the `server.stopping` event.

`runApplication` selects `readStdioConfig` or `readHttpConfig` and passes its result and the corresponding runner to
`launch`. Once the API key passes validation, `launch` creates the YouTube client once. Both transports use the same
startup failure reporting. When a Gemini API key is set, `launch` also creates the video analyzer once and passes it
with the model name. Without the key, it passes `null` instead and the server still starts.
`createToolDependencies` supplies the API-key client and a provider for the selected channel's OAuth client.
`createMcpServer` passes these dependencies to `registerTools`, which gives each tool the ones it uses.
`runApplication` uses `createYoutubeClient` by default, and builds the Gemini analyzer with `createGeminiClient` and
`createGeminiVideoAnalyzer` unless it receives another analyzer factory. End-to-end tests supply a factory that
connects to a local HTTP server. Only the test setup selects this endpoint. It is not a user-facing environment
setting.

## Public search

[`search-youtube`](../guides/tools.md#search-youtube) returns one page of public videos, channels and playlists.
For example, adding a caption filter to a Kyoto walking tour query restricts the results to videos.
For details, the client selects a video's `id` and calls `get-video-info` separately.

`registerTools` passes the server's API-key client and the shared `runTool` to
[registerSearchYoutube](../../src/tools/searchYoutube/registerSearchYoutube.ts).
Search never reads the user's Google authorization. The MCP SDK checks argument types and keys before dispatching
the call through `runTool` to [handleSearchYoutube](../../src/tools/searchYoutube/handleSearchYoutube.ts).

1. `resolveSearchPageRequest` determines the initial criteria, target types and page size.
   Missing or conflicting criteria return `2014` before any channel lookup.
   On subsequent calls, `decodeSearchCursor` restores the resolved criteria, page size and position or returns `2015`.
2. If the first page specifies `channel`, `normalizeChannelReference` extracts an ID or handle.
   Only a handle requires `fetchChannelIdForHandle` to call `channels.list` for the search filter's `channelId`.
3. [fetchSearchPage](../../src/youtubeDataApi/search/fetchSearchPage.ts) calls `search.list` once.
   `parseSearchResponse` reads the ID corresponding to each resource type and adds its URL and display fields
   in the original order. A single unidentified resource fails the whole page with `3006`.
4. When YouTube supplies a `nextPageToken`, `encodeSearchCursor` encodes it with the resolved criteria and page size.
   `handleSearchYoutube` sets `nextCursor` to this string or to `null` if the token is absent, even on an empty page.

The lookup and search share a cancellation signal. Cancellation stops further requests and discards any late result.
Keep cursors out of logs because they can contain the query and location.

## Channel details and subscriptions

Pass a channel result's `id` from [public search](#public-search) in `channels` to inspect the channel with
`get-channel-info` or check the active channel's subscription with `check-my-subscriptions`.
[registerTools](../../src/tools/registerTools.ts) marks all four tools as read-only. After SDK input validation,
the registered callback takes the cancellation signal from `getToolRequestSignal` and calls the handler via `runTool`.

| Handler                                                                                          | Authorization and responsibility                                                                                         |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| [handleGetChannelInfo](../../src/tools/getChannelInfo/handleGetChannelInfo.ts)                   | Calls `fetchChannelDetails` with the API key, selects public fields and returns details or an error per input.           |
| [handleGetMyChannelInfo](../../src/tools/getMyChannelInfo/handleGetMyChannelInfo.ts)             | Verifies the single owner from `channels.list` with the active grant and adds `ownerOnly`.                               |
| [handleListMySubscriptions](../../src/tools/listMySubscriptions/handleListMySubscriptions.ts)    | Uses the active grant to return one subscription page with separate continuation and listing limit fields.               |
| [handleCheckMySubscriptions](../../src/tools/checkMySubscriptions/handleCheckMySubscriptions.ts) | Looks up subscriptions with the active grant. Uses the API key for handle resolution and any necessary existence checks. |

### Verify the subscriber and the destination

The three tools that read private data call `getActiveChannelClient` with `read` at execution time.
They call `confirmStillActive` before returning a body. A selection change during the call (`3210`) or
an identity mismatch (`3211`) discards the collected data.

Listing and targeted checks share [fetchSubscriptionsPage](../../src/youtubeDataApi/subscriptions/fetchSubscriptionsPage.ts).
`parseSubscriptionsPage` verifies the subscriber ID and distinguishes the destination ID from the subscription ID.
`projectSubscription` produces the same shape for a `subscriptions` entry and a positive check's `subscription`.

- For a listing, `resolveSubscriptionPageRequest` resolves first-page settings or restores the subscriber, order,
  page size, description limit and position from the cursor. A different subscriber fails with `2017` before fetching.
  Even with a null `nextCursor`, `exceedsListingLimit` is true for a reported total over 1,000 and null for an unknown total.
- For checks, [lookupSubscriptions](../../src/tools/checkMySubscriptions/lookupSubscriptions.ts) sends up to 50
  distinct IDs via `forChannelId` and follows each batch to completion. For completed lookups with no match,
  `fetchExistingChannelIds` checks only destinations whose existence is still uncertain.
  Only a verified destination can receive `notSubscribed`. Inconclusive checks return `unknown`.

Both batch tools use `prepareChannelInputs` to preserve positions and duplicates. More than ten distinct handles
return `2016` before any request. `lookupChannelHandles` runs up to five lookups concurrently and starts none
after cancellation. Normal misses alone leave `isError` false. For failed requests, `runTool` returns
`isError: true` with the verified results and errors for affected inputs.

## Reading comments

A parent comment starts a thread. To read its replies, pass the returned `parentCommentId` to `list-comment-replies`.
Both handlers use `getActiveChannelClient('readComments')` and the selected channel's OAuth client, including for
public videos. The `youtube.force-ssl` scope is required. Error `3236` means that the grant lacks the required scope.
The viewer's own rating in `viewerRating` therefore belongs to the selected channel.

1. `handleListCommentThreads` accepts one `video` or `channel`. It resolves a channel handle with `channels.list`,
   then `fetchCommentThreadsPage` calls `commentThreads.list` with the video or channel ID and
   `moderationStatus: 'published'`. Video searches support `time` and `relevance`. Channel searches use `time`.
2. `handleListCommentReplies` takes the ID from `snippet.topLevelComment.id`. `fetchCommentRepliesPage` passes it
   to `comments.list` as `parentId`. Both listings retain YouTube's order. Each parser accepts a published or omitted
   moderation status, discards held, spam and rejected rows, and fails the page on an unknown status or malformed row.
3. Subsequent calls take a `cursor` alone. It identifies the tool, resolved target, viewer, page size, thread order
   where applicable, and YouTube page token. Reusing a cursor with another tool or viewer returns `2010`.
   An empty page can still have a `nextCursor` after filtering. Only the absence of a next page token ends the listing.
   Both handlers call `confirmStillActive` before returning a page. A channel switch during the read returns `3210`.

See the [thread handler](../../src/tools/listCommentThreads/handleListCommentThreads.ts),
[reply handler](../../src/tools/listCommentReplies/handleListCommentReplies.ts) and
[comment parsing rules](../../src/youtubeDataApi/comments/commentSnippetSchema.ts).

## Connected channels and comment writes

`registerTools` connects all 26 tools to one `runTool`. Sixteen are read-only, four add resources and can create
duplicates, and six modify or remove existing data. Listing tools before Google authorization requires no
credential reads or external requests.

At startup [createToolDependencies](../../src/tools/createToolDependencies.ts) selects the platform store and
shares that choice between the listing reader and `createActiveChannelClientProvider`. Both read current
registrations at call time. On a `list-connected-channels` call,
[handleListConnectedChannels](../../src/tools/listConnectedChannels/handleListConnectedChannels.ts) uses
`readConnectedChannels` to obtain the registered IDs and selection. An empty registration list needs no lookup.
Otherwise it fetches public titles in batches of 50 with the API key, then reads the store again for the final
order and selection. A lookup failure preserves IDs and available titles. A new registration takes precedence
and discards the list with error `3210`.

For example, to reply, the client passes the confirmed `activeChannelId` as `expectedActiveChannelId`.
It takes `videoId` as `video`, plus `threadId` and `parentCommentId` from one parent row.
The client obtains the user's approval for the target, posting channel and text.

1. After input validation, the registered callback passes the cancellation signal from `getToolRequestSignal` to
   `runTool`. It invokes `handleReplyToComment`. Each operation's handler fixes the operation and output schema
   for [handleCommentWrite](../../src/tools/commentWrite/handleCommentWrite.ts).
2. [prepareCommentWrite](../../src/tools/commentWrite/prepareCommentWrite.ts) normalizes the video ID.
   `getActiveChannelClient` checks the channel before refreshing a token. A mismatch stops the call with `3237`.
   Posting needs no target lookup. Replying or changing a parent needs one thread lookup. Changing a reply
   also requires a lookup by the reply's ID to check its parent and author, for two lookups in total.
3. [sendCommentWrite](../../src/youtubeDataApi/comments/sendCommentWrite.ts) calls `confirmStillActive`.
   A switch stops the operation with `3210`. Otherwise it sends one request with the original authorization.
   `classifyCommentWriteResponse` determines the outcome and `handleCommentWrite` validates the public result.
4. `runTool` returns the body as `structuredContent` and JSON text. Stopped, refused and unconfirmed writes set
   `isError` to true and report only requested IDs in `requestedTarget`. An invalid video produces a text-only
   error. External cancellation propagates without resubmitting the write.

Logs exclude submitted and returned text, credentials, raw responses and cancellation reasons.
See [request counts and live acceptance](./testing.md#comment-write-tests).

## Playlist management

A playlist entry identifies one occurrence of a video. For example, if a video appears twice in one playlist, both
entries share a `videoId` but have distinct `playlistItemId` values. The following tools use that distinction to
read a playlist, move or remove selected entries, edit playlist settings, or delete the playlist.

### Reading playlists and selecting entries

`list-channel-playlists` lists a channel's public playlists with the server's API key. `handleListChannelPlaylists`
normalizes a channel ID, handle, or channel URL. For a handle it first resolves the channel ID with `channels.list`.
`fetchChannelPlaylistsPage` calls `playlists.list` for that ID and returns one page of verified public playlists.
After all pages, an empty list means the lookup succeeded with no public playlists. A failed lookup returns an error.

`list-playlist-items` returns one page per call for ordinary listing. With `match`, `listMatchingPlaylistItems`
tries the first page with the API key. If YouTube denies access or reports that the playlist is missing, it retries
that page with the selected channel's read access. It uses the first successful page's credentials to find every
occurrence of the requested videos and returns the entries in playlist order. `playlistPosition`
counts from one in the full playlist. To remove the second copy of a video, the client selects the second matching
entry and passes its `playlistItemId` to `remove-videos-from-playlist`.

### Writing to an owned playlist

`remove-videos-from-playlist`, `update-playlist`, and `delete-playlist` request write access for the selected channel.
`confirmOwnedPlaylistTarget` checks that the channel owns the playlist.
Each write function calls `confirmStillActive` to verify the channel selection immediately before sending its request.

| Tool                          | API operation and result                                                                                                                                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `remove-videos-from-playlist` | `handleRemoveVideosFromPlaylist` checks which entry IDs belong to the playlist, then calls `playlistItems.delete` once per distinct matching ID. The result records the outcome for each entry.                                                      |
| `update-playlist`             | `handleUpdatePlaylist` reads the current settings with `fetchPlaylistForUpdate`. `buildPlaylistUpdateText` applies the requested edits to the original text and translations. `updatePlaylist` sends the resulting resource with `playlists.update`. |
| `delete-playlist`             | `deletePlaylist` passes the playlist ID to `playlists.delete`. This removes the playlist and its entries. The videos remain on YouTube.                                                                                                              |

For example, to edit the description of an existing Japanese translation, pass `ja` as `targetLanguage` and the new
description. The update keeps the Japanese title and other translations.
It also sends the original title read from `snippet.title`, which YouTube requires when
updating the snippet. When changing visibility, `updatePlaylist` includes the existing podcast status if present.

`classifyPlaylistManagementResponse` returns `updated` for HTTP 200 when the playlist ID, text in every language,
and any submitted status match the response. For an explicitly cleared description or for text moved between the
original and a translation, `matchesPlaylistUpdateText` accepts either an empty string or an omitted description
field for the affected text. HTTP 204 confirms an entry removal (`removed`) or a playlist deletion (`deleted`).
If the server cannot determine the effect after sending a write, it returns `unconfirmed` and does not resend it.

The [playlist management tests](./testing.md#playlist-management-tests) cover these reads, writes, and outcomes.

### Moving a playlist entry

`handleMovePlaylistItem` normalizes the playlist reference and obtains write access for the selected channel.
It checks playlist ownership and the destination against the item count, then reads the specified `playlistItemId`
to verify its membership and video reference. A failure at these checks returns `notExecuted`. For example,
position 4 in a three-entry playlist returns error `3311` before sending an update.

`movePlaylistItem` rechecks the selected channel immediately before sending one `playlistItems.update`, even for
the current position. The request uses the verified entry ID, playlist ID and video reference, and subtracts one
from the requested `playlistPosition` for YouTube's zero-based position. An HTTP 200 response with the expected
entry ID, playlist ID and position yields `moved` and the confirmed one-based position. A definite rejection
yields `failed`, including error `3310` when manual ordering is required. An uncertain result after dispatch
yields `unconfirmed` (`3304`). The server does not retry the update. Read the same entry ID to check its position.

See the [move handler](../../src/tools/movePlaylistItem/handleMovePlaylistItem.ts),
[write request](../../src/youtubeDataApi/playlists/movePlaylistItem.ts) and
[response classification](../../src/youtubeDataApi/playlists/classifyPlaylistManagementResponse.ts).

## Subtitle listings and transcripts

`list-video-subtitles` lists all tracks. `get-video-transcript` returns one selected track in pages.
For a video with automatic English captions and Japanese uploader subtitles, the list contains both.
`languages: ["en", "ja"]` selects English. Adding `subtitleType: "manual"` selects Japanese.

1. [Listing](../../src/tools/listVideoSubtitles/handleListVideoSubtitles.ts) and the
   [first transcript call](../../src/tools/getVideoTranscript/handleGetVideoTranscript.ts) normalize the video ID and
   call [fetchSubtitleInventory](../../src/tools/videoSubtitles/fetchSubtitleInventory.ts) once per request.
   Only `fetchSubtitleInfo` passes `youtube:skip=translated_subs,hls` to yt-dlp when retrieving metadata.
   `detectSubtitleGaps` detects missing languages. `collectSubtitleCandidates` excludes automatic translations
   and retains original tags and formats.
2. Listing requires complete information for both types.
   [buildSubtitleList](../../src/tools/videoSubtitles/buildSubtitleList.ts) groups public rows and keeps reasons for
   unavailable tracks. Listing skips text downloads, audio language lookups and storage.
3. For transcripts, [decideSubtitleSelection](../../src/tools/getVideoTranscript/decideSubtitleSelection.ts) checks
   the required types in preference order. Once a winning group is known, gaps in lower priorities do not affect it.
   Only when languages are omitted and candidates of that type have at least two distinct known tags does the server
   look up the default audio language with its API key.
   [fetchVideoSubtitles](../../src/tools/getVideoTranscript/fetchVideoSubtitles.ts) uses `selectSubtitleCandidate`
   to pick one track and passes its original tag and the same metadata to `fetchSelectedWebVtt`.
   A failed download ends the request.
4. If no candidate matches, both types must be complete. Missing information yields only the cause of the failure.
   No tracks gives `3109`, except immediately after a stream, when the archive is still processing (`3106`).
   If tracks exist but none qualify (`3119`), `handleGetVideoTranscript` attaches the full list and the code and
   message from the same error to the failure response.
5. The handler converts WebVTT timed text into segments for storage.
   With `cursor` alone, `readNextTranscriptPage` returns the saved continuation without external calls.

Both tools apply one 50-second deadline and MCP cancellation across each request.
`trackCleanup` lets shutdown wait for child process and temporary file cleanup.

## Video analysis

`analyze-video` sends a range of a public video and the user's question to Gemini, and returns the answer with the
scenes that support it. The tool was added in v1.4.0.
The tool code (`src/tools/analyzeVideo/`) does not use the Gemini SDK. It asks for an analysis through the
`VideoAnalyzer` type in `src/videoAnalysis.ts`, which `src/gemini/` implements, so neither imports the other.
Tests that send requests to a local fake API, or a future analysis method, can replace the analyzer without changing
the tool code.

`analyze(request, signal)` of `VideoAnalyzer` sends one analysis request without retrying.
`request` is a `VideoAnalysisRequest`: the normalized video ID, the resolved range `range`, the optional `fps` and
`mediaResolution`, the question, and the model name.
On success, the `data` of the `Result<VideoAnalysis>` holds the answer `answer` and the supporting scenes `evidence`.
A rejection by Gemini or a failed connection is returned as a failed `Result` with a classified error.
When `signal` aborts, the promise rejects with `signal.reason`, so the caller can tell its time limit from a client
cancellation.

In the following diagram, solid arrows pass values created at startup, and dotted arrows show a dependency on a type.

```mermaid
flowchart LR
  RA["runApplication: at startup"] -- "creates once when a key is set" --> G["createGeminiVideoAnalyzer (src/gemini/)"]
  RA -- "analyzer and model name" --> H["handleAnalyzeVideo (src/tools/analyzeVideo/)"]
  G -.-> T["VideoAnalyzer type (src/videoAnalysis.ts)"]
  H -.-> T
```

### Steps of one call

`handleAnalyzeVideo` works in the following order.
When a step fails, it returns that `Result` unchanged and skips the remaining steps.

1. If the Gemini setting `videoAnalysis` is `null`, it returns `3401` without sending any request to YouTube or Gemini.
2. `normalizeVideoId` normalizes the video URL or ID, and one `videos.list` call through `fetchVideos` reads the video
   length. This call uses the YouTube request timeout.
   It returns `3005` when the response has no such video, and `3411` when the video has no length (a live or upcoming
   stream).
3. `resolveAnalysisRange` resolves the range from `startSeconds`, `endSeconds`, the video length, and the length one
   call can analyze. An invalid range returns `2011`.
4. `runWithDeadline` creates a `signal` that combines the 50-second time limit (`ANALYSIS_TIMEOUT_MS`) with client
   cancellation, and calls `analyze`. At the time limit it returns `3407`. A client cancellation rejects with the
   cancellation reason.
5. On success, it returns the answer and evidence with the analyzed range `analyzedRange`, the video length, and the
   settings used, `settings`. Evidence times are kept as Gemini gave them and are not removed when they fall outside
   the analyzed range.

### Range per call

`src/tools/analyzeVideo/analysisLimits.ts` defines the tokens per frame for each media resolution
(`TOKENS_PER_FRAME`), the audio tokens per second (`AUDIO_TOKENS_PER_SECOND`), and the input limit per call
(`MAX_ANALYSIS_TOKENS`). `resolveAnalysisRange` estimates the tokens per second from `fps` and the media resolution,
and finds how many seconds fit within the limit.
The end is the smaller of the start plus those seconds and the requested end (the video length when omitted).
When the limit would leave a remainder shorter than 2 seconds (`MIN_REMAINING_SECONDS`), the remainder is included in
this call. This is because, for a video whose length YouTube reports 1 second longer than the player shows, Gemini
rejects a range that starts in that last second.
The estimates are based on token counts measured with the default model `gemini-4-hydrogen` on December 11, 2026.

### Responsibilities in `src/gemini/`

| File                                      | Responsibility                                                                                                                                |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/gemini/createGeminiClient.ts`        | Creates the SDK client with an explicit key, API version `v1`, and endpoint, and disables the SDK's debug output                              |
| `src/gemini/createGeminiVideoAnalyzer.ts` | Implements `VideoAnalyzer`. Sends one `interactions.create` request without retrying and logs its completion                                  |
| `src/gemini/buildAnalysisRequest.ts`      | Builds the request from the video URL and range, `fps` and media resolution, the instructions and question, and the JSON schema of the answer |
| `src/gemini/analysisAnswerSchema.ts`      | Validates the answer and converts the evidence times (`M:SS` or `H:MM:SS` strings) to seconds                                                 |
| `src/gemini/parseAnalysisResponse.ts`     | Validates the interaction status and the answer, and converts them to `VideoAnalysis`                                                         |
| `src/gemini/classifyGeminiError.ts`       | Classifies SDK failures as `3402`–`3406` or `3408`–`3410` from the HTTP status and the reasons in the body                                    |
| `src/gemini/readAnalysisUsage.ts`         | Reads the token counts to log and leaves invalid values out of the log                                                                        |

The SDK does not validate responses, so `parseAnalysisResponse` and `readAnalysisUsage` validate every field they use.
`createGeminiClient` passes the key, endpoint, and API version as arguments, so SDK environment variables such as
`GEMINI_API_KEY` cannot change where the key is sent. The SDK's debug output writes the request headers, including the
key, to stdout and would also corrupt stdio MCP messages, so `GOOGLE_GENAI_DEBUG` is removed from the environment.

`classifyGeminiError` classifies HTTP failures as follows. A request that does not complete is `3408`, and a response
body that the SDK cannot parse is `3410`.

| HTTP status | Reason in the body                                      | Code   |
| ----------- | ------------------------------------------------------- | ------ |
| 400         | `API_KEY_INVALID`                                       | `3402` |
| 400         | Another reason, or none                                 | `3406` |
| 401         | ―                                                       | `3402` |
| 402         | ―                                                       | `3403` |
| 403         | None                                                    | `3405` |
| 403         | `FREE_TIER_VERIFICATION_REQUIRED` or `BILLING_DISABLED` | `3403` |
| 403         | Another reason                                          | `3402` |
| 404         | ―                                                       | `3406` |
| 429         | ―                                                       | `3404` |
| Other       | ―                                                       | `3409` |

In requests on December 11, 2026, only the response for an invalid key had a reason. Members-only and upcoming videos
returned a 403 without a reason, so that response is `3405`. A media resolution that video does not support, a live
video, and a range starting in the last second returned 400, and an unknown model returned 404. These are `3406`,
because the same request fails again.

See the [analysis handler](../../src/tools/analyzeVideo/handleAnalyzeVideo.ts),
[range resolution](../../src/tools/analyzeVideo/resolveAnalysisRange.ts),
[analyzer](../../src/gemini/createGeminiVideoAnalyzer.ts) and
[error classification](../../src/gemini/classifyGeminiError.ts).

## Transports and shutdown

`createMcpServer` creates a fresh `McpServer` for each connection or request that requires one in the SDK.
Both transports register the same tool definitions. The HTTP listener remains available after an individual request
finishes. `createMcpServerLifecycle` tracks the instances and promises for connection closure and tool completion.
Even when the SDK calls `onclose` first, the lifecycle continues tracking the instance until its tools finish cleanup.

The arrows below show startup calls and the data they pass. `runApplication` starts only the selected transport.
The transport calls `createMcpServer` for each connection or request.

```mermaid
flowchart TD
  I["index.ts reads startup arguments"] --> A["runApplication"]
  A --> C["Read transport settings and create the YouTube client"]
  A --> S["createStdioRunner"]
  A --> H["createHttpRunner"]
  S --> PS["createProcessShutdown manages process shutdown"]
  H --> PS
  S --> ST["startStdioServer"]
  H --> HT["startHttpServer"]
  ST --> F["createMcpServer registers the shared tools"]
  HT --> F
  F --> L["lifecycle tracks connections and tool completion"]
```

The HTTP transport uses a Node.js `http.Server` to listen on `127.0.0.1`. After checking Host and Origin, it forwards
requests for `/mcp` through `toNodeHandler` to `createMcpHandler`. The SDK handles the request body limit, protocol
validation, JSON-RPC parsing, and JSON or SSE responses. `HttpServerHandle.port` reports the actual listening port.
Internal tests can request an available port using `port: 0`. A user setting of `HTTP_PORT=0` is a configuration error.

Each transport supplies its own cleanup operations. The default exit codes for shutdown reasons come from a shared
definition. On a stop request, `createProcessShutdown` retains the first reason, gives an existing nonzero exit code
precedence, and sets a single one-second deadline. It invokes the cleanup starters synchronously so `lifecycle.close()`
and transport shutdown begin in parallel. When all supplied cleanup operations finish, `createProcessShutdown` calls
`shutdownLogging()`.

HTTP cleanup cancels any pending startup wait and waits for the startup promise that was active at the stop request to
resolve or reject. If the deadline expires, shutdown attempts to force-close HTTP connections, cuts off logging, and
exits the process. The stdio shutdown path skips the HTTP disconnection step. After startup, `runApplication` logs
uncaught exceptions and unhandled promise rejections as `server.runtime_failed` and starts the same shutdown sequence.
`createProcessShutdown` owns the deadline for both the lifecycle and the transport. An ordinary rejected or disconnected
HTTP request ends only that request. A failure of the listener itself follows the server failure path.

For the listening port and permitted hosts and origins, see
[Change the port or allowed hosts and origins](../guides/connections.md#change-the-port-or-allowed-hosts-and-origins).
For the HTTP body size limit and receive deadline, see
[Run the server over Streamable HTTP](../../README.md#run-the-server-over-streamable-http).

## Imports and runtime resolution

Use an alias for the target root directory when an import would otherwise start with `../`. For example,
`src/tools/getVideoInfo/handleGetVideoInfo.ts` imports the shared logger as follows.

```ts
import { logger } from '#src/logging/index'
```

`#src/*` maps to `src/`, `#lib/*` to `lib/`, `#test/*` to `test/`, and `#scripts/*` to `scripts/`.
Omit the extension on alias imports. For relative imports from the same directory or a child directory, include the
`.ts` extension, as in `./constants.ts`. ESLint disallows imports from `lib/` to `#src/*`, `#test/*`, and `#scripts/*`,
and from `src/` to `#test/*` and `#scripts/*`. This keeps the library independent of the application and keeps test
code and development scripts out of production dependencies.

The Node.js `imports` field in `package.json` defines the mappings. For `#src` and `#lib`, the `development` condition
selects the `.ts` source. The default selects the compiled `.js` file under `dist/`. For example,
`#src/logging/index` resolves to `src/logging/index.ts` during development and `dist/src/logging/index.js` at runtime.
`#test` and `#scripts` point to `.ts` files in both cases because the build excludes those directories.

| Command or execution path                                                                        | Resolution                                                                                                           |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Type checking, build, and TypeDoc                                                                | Read the source using `customConditions: ['development']` from `tsconfig.json`                                       |
| `npm run dev`, `npm run dev:http`, `npm run test:cases:check`, and `npm run test:cases:export`   | Pass `--conditions=development` to tsx to run the source                                                             |
| Vitest tests and test registration collection                                                    | Read the source with `development` and Node.js conditions enabled by `ssr.resolve.conditions` in `vitest.config.mjs` |
| Child processes for logging integration tests                                                    | Pass `--conditions=development` to Node.js to run the source                                                         |
| `npm start`, `npm run start:http`, the Inspector, and server child processes in end-to-end tests | Run the compiled JavaScript with the default conditions                                                              |

`--conditions=development` is the Node.js startup option that selects the `development` branch of `imports`. Scope it
to the development commands. A global `NODE_OPTIONS` setting would affect other executions. When an end-to-end test
preloads TypeScript for the test itself, the server still uses `dist/`.

Aliases remain in the compiled files. A runtime installation therefore needs `package.json` with its `imports` map,
along with `dist/` and the dependencies. TypeScript's `rewriteRelativeImportExtensions` rewrites `.ts` to `.js` in
relative imports starting with `./`. For disallowed imports and the division of work between linting and formatting,
see [Code conventions and formatting](./workflow.md#code-conventions-and-formatting).

## Results and errors

`AppError` represents an application failure and extends the standard `Error` class. The catalog in
`src/errors/errorConfigs.ts` defines each error's code, severity, and message. For example, the message for
`YOUTUBE_HTTP_ERROR` is `YouTube API returned HTTP {httpStatus}.`. At creation time, `params` supplies the placeholder
values and `cause` can retain the original exception. The same factory works for new entries in the catalog.

At module load time, the application generates `ERROR_NAMES` from the keys in `errorConfigs`. Each value is the name
itself. For example, `ERROR_NAMES.YOUTUBE_HTTP_ERROR` is the string `'YOUTUBE_HTTP_ERROR'`. Importing `ERROR_NAMES`
as `EN` allows `EN.YOUTUBE_HTTP_ERROR`. A property reference supports the editor's go-to-definition and rename
operations. Direct string names are also checked against `ErrorName`, the type of the defined keys.

Operations that return success or failure as a value use `Result<T>`, where `T` is the type of the success value.
`success(data)` returns `ok: true` and `data`. `failure(name, { params, cause })` returns `ok: false` and `error`.
`failure()` constructs the `AppError` internally, so fetch and parsing functions can return a failure in one call.
Each error definition determines whether `params` is required and which fields it accepts. For example,
`YOUTUBE_HTTP_ERROR` requires `params.httpStatus`. Supply the optional `cause` to retain the underlying cause, such as
a caught exception.

```ts
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure } from '#src/result/index'

const result = failure(EN.YOUTUBE_HTTP_ERROR, {
  params: { httpStatus: 404 },
})
// result.error.message is 'YouTube API returned HTTP 404.'.
// Creating this result neither throws nor writes a log entry.
```

When propagating a failure, return the same `Result` to preserve the original exception and the stack at the point of
detection. The tool entry point checks `result.ok`. On failure it uses `logger[result.error.level]()` to select the
severity from the catalog and writes the detailed record once. `failure()` and functions that propagate an existing
failure leave logging to the entry point. Code paths such as startup or transport failures that log without returning
a `Result` can construct an error with `new AppError(name, { cause })`.

```ts
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'

logger.error('server.startup_failed', { error: new AppError(EN.CONFIG_MISSING_API_KEY) })
```

Keep error definitions in `src/errors/errorConfigs.ts`. `src/errors/index.ts` passes them to the factory in
`lib/errors/createAppErrorClass.ts` and creates the application class once. Import `AppError`, `ERROR_NAMES`, and the
associated error types from `src/errors/index.ts`.
Import `Result<T>`, `success`, and `failure` from `src/result/index.ts`.

`src/result/` depends on `src/errors/`. The error module is independent of the result type, so startup and log
formatting code can reference the definitions directly. Import the generic `MessageParams` type from `lib/message.ts`.
The shared library's `Result<T, E>` accepts an error type `E`.
The application's `Result<T>` fixes that type to `AppError`.
The library's `failure(error)` wraps an existing value. The application's `failure(name, options)` creates the
corresponding error from its name and wraps it.

The detailed design lists the error categories known at design time. When implementation uncovers another failure
condition, check whether an existing category describes both its meaning and the action a user can take to recover.
Reuse the category when it covers both. When proposing a new one, describe what triggers it, why the existing
categories fall short, and how the user can recover. Propose the corresponding changes to the detailed design and
error catalog together. Even while a public error code is being decided, application code that returns a failure as a
value uses the shared application `Result<T>` with an `AppError`.

## Logging API

Use `logger` and `withLogContext` from `src/logging/index.ts`. The application creates the shared logger once by
passing the log levels, a configuration getter, and a record formatter to `createLogging`. It creates Pino and the
destination lazily on the first log call. Each logger maintains its own shutdown state.

`withLogContext` establishes a scope that adds the tool call's UUID (`logContextId`) and tool name (`toolName`) to log
records. Node.js `AsyncLocalStorage` propagates these values across asynchronous operations. Fetch and parsing
functions can use the shared logger without extra logging parameters.

The shared tool runner, `runTool`, calls `withLogContext()` once per invocation. Call `logger.debug()`, `logger.info()`,
`logger.warn()`, or `logger.error()` to select the severity. All methods accept the same argument format for ordinary
and error records. `withLogContext()` associates the context with the call. `runTool` records the start and completion,
measures the duration, and catches exceptions.

A log `message` can contain `{name}` placeholders. Supply their values in the `params` object. Names begin with an
ASCII letter or `_` and can contain ASCII letters, digits, and `_`. Missing keys leave the corresponding placeholder
in the text. `params` accepts arbitrary keys, and the formatter converts values to strings for substitution. The JSON
record stores the resulting message in `msg` and the variables in `variables`.

```ts
import { logger, withLogContext } from '#src/logging/index'

withLogContext('get-video-info', async () => {
  logger.debug('tool.started')
  // Logs from asynchronous fetch operations also carry this request's ID.
  logger.info('tool.completed', {
    message: 'Completed {operation}.',
    params: { operation: 'get-video-info' },
    outcome: 'success',
    durationMs: 245,
  })
})
```

### Errors and omitted fields

The optional `error` field passed to a logger method accepts an `AppError`. To record a standard `Error` or another
value as the cause, construct the appropriate `AppError` and pass the underlying value as its `cause`. When `message`
is omitted and an `AppError` is present, the logger uses `AppError.message` as `msg` without expanding it again. If
`error` is also absent, the logger expands the event name using `params` to obtain `msg`.

When a call omits `params`, the logger uses `AppError.params` if available. Explicit `params` supplies the entire set
of values for that log call. `AppError.params` stays unchanged. When both `params` and `error` are absent, the record
omits `variables`. When an `AppError` is present and neither the error constructor nor the logger call received
`params`, `variables` is `{}`.

### Call sites and what can be logged

For both ordinary and failure records, the logger captures the call site and stack automatically. Separate fields
identify where an error was created and where it was logged. Stack traces omit leading internal frames from
`failure()`, `AppError`, and the logger so the first visible location identifies the code that detected or reported the
event.

Pass only values suitable for disclosure in `params`. Keep API keys, input video URLs, video information, and API
response bodies out of it. If a successful YouTube API HTTP response contains invalid JSON, the fetch code retains the
original syntax error as `cause`. If parsing the body of an unsuccessful HTTP response fails, the code preserves the
HTTP status classification and leaves that parsing exception out of `cause`. When summarizing a cause, the logger
omits its message because it might contain fragments of the response body. The original `AppError` and `cause` remain
available in memory. See the [logging guide](./logging.md) for output fields, cause summaries, redaction, and the
conditions under which records may be lost.

## Build and API documentation

`tsconfig.build.json` sets `rootDir` to `.` and builds both `lib/` and `src/`. Their output directories are
`dist/lib/` and `dist/src/`. The startup file is `dist/src/index.js`. Type checking, ESLint, and TypeDoc also cover
both source directories. TSDoc comments in the source describe each API's parameters, return value, and behavior when
arguments are omitted. Run `npm run docs:build` to generate the API documentation.

For test case descriptions, registration, and catalog generation, see [Testing and test case management](./testing.md).
