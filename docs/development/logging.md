# Logging

[日本語](./ja/logging.md)

This guide explains how to read server logs, what happens to sensitive data, and how shutdown affects log delivery.
For setup and startup, see the [README](../../README.md). To interpret tool error responses, see
[Error codes and recovery](../guides/errors.md). For the APIs used to write logs, see
[Architecture and internal API](./architecture.md).

## Events

The server uses Pino to write one JSON record per line to `stderr`. Set `LOG_LEVEL` to `debug`, `info`, `warn`,
or `error`. The logger trims surrounding whitespace and defaults to `info` for an unset, empty, or invalid value.
It reads the setting on the first logger call and uses that value for subsequent calls.
The logger emits records at or above the configured minimum level.

Once `runTool` starts a tool, it records one `tool.completed` event when the call finishes. On success it uses
`info`. On failure, the same record includes the error, and the error classification determines the level
(`info`, `warn`, or `error`). If the tool detects client cancellation during execution, it records
`outcome: cancelled` at `info`.
A `get-video-info` result can include an invalid input or an unavailable video and still count as a successful
tool call. For each invalid video item in the API response, the server emits a `youtube.response.item_invalid`
warning with the location of the problem and a fixed description.
Set `LOG_LEVEL=debug` to see tool starts and the start and end of individual YouTube API requests and transcript
retrieval stages.

Once the server verifies that an API key is configured, it logs `server.starting` at `info`.
It logs `server.stopping` at `info` when shutdown begins.
Configuration and startup failures produce `server.startup_failed` at `error`.
MCP runtime failures produce `mcp.runtime_failed` at `error`.
The HTTP server records `server.started` once it starts listening and `server.runtime_failed` if it fails afterward.
Uncaught exceptions and unhandled promise rejections after startup also produce `server.runtime_failed` at `error`.

All records for one tool call share the same `logContextId` and `toolName`. Concurrent calls get distinct IDs.
Records outside a tool call, including startup and shutdown, omit both fields.

### Transcript retrieval

On the first `get-video-transcript` request, the `video` input starts transcript retrieval. Filter by
`toolName` equal to `get-video-transcript`, then follow a single `logContextId` to see the stages of one request.
The `variables.stage` values are `prepare` for preparing the executable, `list` for retrieving the caption list,
and `download` for fetching the selected caption text.

| Event                                  | Level   | Meaning                                                                                                                                                 |
| -------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `transcript.stage.started`             | `debug` | The stage identified by `variables.stage` started.                                                                                                      |
| `transcript.stage.completed`           | `debug` | The stage ended with an `outcome` of `success`, `failure`, or `cancelled`. `durationMs` gives the elapsed time for the stage.                           |
| `transcript.conversion.segment_errors` | `warn`  | Some segments contained errors during initial conversion. `variables.affectedSegmentCount` counts affected segments in the entire retrieved transcript. |
| `transcript.cleanup.unconfirmed`       | `warn`  | The server could not confirm cleanup after the `list` or `download` stage identified by `variables.stage`. It logs one event per affected stage.        |

The `prepare` stage also runs when the server verifies and reuses a stored executable. Its presence alone does
not tell you whether the server downloaded the executable again.
If `list` ends in `failure`, the server skips the caption download.
When caption selection requires the video's default audio language, the request also produces
`youtube.request.started` and `youtube.request.completed`.
A subsequent `cursor` request reads the stored transcript and produces no retrieval stage events.

When a transcript request reaches its 50-second deadline, `tool.completed` records a failure with error code
`3118`. A stage interrupted by that deadline records `outcome: cancelled` in `transcript.stage.completed`.

For example, if 2 of 10 segments have unreadable timestamps, `variables.affectedSegmentCount` is `2`.
If the server can return a page from that transcript, `tool.completed` records `outcome` as `success`.
Cleanup can continue after the response, so `transcript.cleanup.unconfirmed` can appear after `tool.completed`.

### Video analysis

When `analyze-video` sends a request to Gemini, the records with the same `logContextId` include the following events.
A call that ends before reaching Gemini, such as with `3401`, `2011`, `3005`, or `3411`, has none of them.

| Event                       | Level   | How to read it                                                                                                                                                                                        |
| --------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gemini.analysis.started`   | `debug` | The request to Gemini is being sent.                                                                                                                                                                  |
| `gemini.analysis.completed` | `info`  | The request ended. `outcome` is `success`, `failure`, or `cancelled`, and `durationMs` is the duration of the Gemini request. When a response arrived, `variables` holds its status and token counts. |

When a response arrived, `variables` has the following fields. A value that the response omits or that is invalid is
left out together with its field.

| Field                   | Meaning                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| `interactionStatus`     | Status of the response, such as `completed`. `unrecognized` unless it is a short lowercase identifier. |
| `totalInputTokens`      | Input tokens, including the video and the text.                                                        |
| `inputTokensByModality` | Array of input tokens per modality, such as `video` or `text`.                                         |
| `totalOutputTokens`     | Tokens in the answer.                                                                                  |
| `totalThoughtTokens`    | Tokens that the model used for thinking.                                                               |
| `totalCachedTokens`     | Input tokens read from the cache.                                                                      |
| `totalToolUseTokens`    | Tokens used by tools.                                                                                  |

Gemini may charge for a response whose answer fails validation, or one that arrives just after cancellation.
So when a response arrives, the token counts are logged even if `outcome` is `failure` or `cancelled`.
The key, the request body with the question, and the response body with the answer are not logged.

When the 50-second time limit is reached, `tool.completed` records the failure with code `3407`, and
`gemini.analysis.completed` has `outcome: cancelled`. When the client cancels, both events have `outcome: cancelled`.

When a Gemini API key is set and the environment variable `GOOGLE_GENAI_DEBUG` is set too, the server removes the
variable at startup and logs
`gemini.sdk_debug.ignored` at `warn`. The SDK's debug output writes the request headers, including the key, and the
request body to stdout.

## Error records

The `error` field in a failure record contains the application's error type name, numeric code, public message,
and stack at the time the error was created. When the error retains its cause, `error.externalCause` summarizes it.
For an `Error` cause, the summary includes the name, any string or numeric code, and a summary of the next cause
if present. For other values, `valueType` records the result of `typeof`, with `null` represented as
`valueType: 'null'`. The logger omits the value itself. It stops at circular causes and records `circular: true`.
For all failure classifications, it omits the cause's `message`, `stack`, and other extra properties.

## Output fields

The log call site and the error creation site have separate fields.

| Field                                         | Meaning and when it appears                                                                                                                                                         |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `event`, `msg`                                | Event identifier and formatted log message.                                                                                                                                         |
| `logContextId`, `toolName`                    | Per-call UUID and tool name. Included during a tool call.                                                                                                                           |
| `outcome`, `durationMs`                       | Success, failure, or cancellation and duration in milliseconds. Included on completion of a tool call, YouTube API request, transcript retrieval stage, or Gemini analysis request. |
| `reason`, `exitCode`                          | Shutdown reason and exit code. Included on `server.stopping` and for invalid startup arguments.                                                                                     |
| `source.file`, `source.line`, `source.column` | File containing the call to a `logger` method and its one-based line and column. If the location is unavailable, the logger omits the entire `source` object.                       |
| `source.function`                             | Name of the function that called the `logger` method, or an empty string when unknown.                                                                                              |
| `stack`                                       | Call stack when the `logger` method was called.                                                                                                                                     |
| `error.name`, `error.code`, `error.message`   | Application error type name, numeric code, and public message. Included when recording an error.                                                                                    |
| `error.stack`                                 | Call stack when the error was created. Omitted if unavailable.                                                                                                                      |
| `error.externalCause`                         | Summary of the cause. Only included if the error retains the cause.                                                                                                                 |
| `variables`                                   | Values used to format the log message or explain an error.                                                                                                                          |

`source.file` is an absolute path or a file URL in the runtime environment. When source maps are available,
the logger maps source locations back to the original TypeScript. Starting the compiled application with
`--enable-source-maps` also maps stack locations back to TypeScript. Both `npm start` and `npm run inspect`
include this option.

## Redaction

On initialization, the logger reads `YOUTUBE_API_KEY` and `YOUTUBE_MCP_GEMINI_API_KEY` and trims surrounding
whitespace. If a trimmed key is nonempty, the logger replaces every exact occurrence of it in output JSON string values
with `[Redacted]`.
Property names, encoded forms of the key, and other secrets are outside the scope of redaction.
Pass only information suitable for disclosure to the logger.

## Delivery guarantees and shutdown

The logger writes asynchronously and buffers up to 256 KiB of pending output. It retries transient
`EAGAIN` and `EBUSY` failures up to 3 times and resets the retry count after successfully writing pending data.
When the buffer is full, the logger drops new records. After an initialization failure or an unrecoverable write
failure, logging stops for the rest of the process. A formatting or JSON serialization failure drops only the
affected record.

On a shutdown request, the server starts a one-second timer that cuts off any remaining work. It closes the
connection, records any errors from closing it, and waits for active tools to finish with success, failure,
or cancellation. If transcript retrieval registered pending cleanup, the server waits for that work to finish.
It then stops accepting new log records and flushes the records it already accepted. The connection, active tools,
transcript cleanup, and log flush all share the one-second deadline set by the shutdown request.
The timer requires a running event loop. CPU-bound work can delay it, so the deadline does not guarantee an exact
wall-clock exit time. Sending a tool response does not depend on successful log delivery.

A normal stdio disconnect exits with code `0`. Configuration or startup failures use `1`, SIGINT uses `130`,
and SIGTERM uses `143`. The HTTP server continues running when an individual request ends and exits with `1`
on a listener failure. An uncaught exception or unhandled promise rejection after startup stops the server with
reason `UNEXPECTED_ERROR` and exit code `1`. A previously set nonzero exit code takes precedence.
