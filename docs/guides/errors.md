# Error codes and recovery

[日本語](./ja/errors.md)

Use this guide to look up a YouTube MCP Server error and find out how to recover.
Version 1.9.0 adds `3119` when no downloadable subtitles match and `3120` for missing languages in a subtitle list.
Version 1.8.0 added `2016` for too many distinct handles and `2017` for an invalid subscription list cursor.
See [channel details and subscriptions](#channel-details-and-subscriptions) for recovery steps.
Version 1.7.0 added `3237` and `3601`–`3607` for comment writes.
For [search-youtube](#search-youtube), check the search criteria for `2014` and the search cursor for `2015`.
Version 1.4.0 introduced `2011` and `3401`–`3411` for `analyze-video` and restored `3005`.
For tool arguments and output examples, see the [tool reference](./tools.md).
For installation, see the [README](../../README.md).
For help connecting your Google account, see the [connection guide](./connections.md).

## Where to find the error

For example, call `list-my-playlists` before connecting a Google account for the first time. The tool returns this text.

```text
Google connection required. Run youtube-mcp-server auth login --client-file <path>. [3201]
```

Here `3201` means the server needs a Google connection to list playlists owned by the selected channel.
The MCP client should show the user the login command.
Run it in a terminal on the server's host, grant access in the browser, and call `list-my-playlists` again.
On first login, replace `<path>` in `--client-file <path>` with the path to your desktop OAuth client JSON file.

| Where it happened                      | Where to find the code or reason                                                                  | How to use the result                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Tool failure without a result body     | `isError: true`. The text in `content[0].text` ends with `[code]`.                                | The response omits `structuredContent`.                                                                                              |
| One input to `get-video-info`          | The affected video's entry in a successful response contains `error.code` and `error.message`.    | Use `input` to identify the video. The other entries are still usable.                                                               |
| No matching transcript                 | `isError: true`. `structuredContent.error.code` is `3119`. The text contains the same JSON.       | Review the complete `subtitles` list before changing preferences.                                                                    |
| One subtitle segment                   | The affected entry in `segments` contains `error.message` on an otherwise successful page.        | The explanation has no numeric code. Other segments and any values the server could read from the affected segment remain available. |
| Authentication command in a terminal   | `auth login`, `auth use`, and `auth logout` write a message ending in `[code]` to standard error. | Carry out the recovery steps in the terminal.                                                                                        |
| Server startup, connection, or runtime | The JSON log on the server's standard error contains `error.code`.                                | Even if you cannot call a tool, you can check the terminal where you started the server or the server logs in your MCP client.       |

The MCP SDK rejects argument types and keys that do not match the input schema. Such errors have no application code.
For example, a transcript request containing both `video` and `cursor` fails validation.
Send `video` with optional `languages` and `subtitleType` for the first page or only `cursor` for the next page.
The same validation rejects an addition with zero videos or more than ten before any write is sent.
It also rejects `mediaResolution: "ultra_high"` for `analyze-video` before anything is sent to Gemini.

### Recovering a playlist write

When any of the six playlist write tools returns an outcome, you can read it in `structuredContent`
and as JSON in `content[0].text`, even when `isError` is true.
If a tool cannot parse its `playlist` ID or URL, it sends no write and returns a text error (`2007`).

| Tool                          | Where to find the outcome                                                                                                               | How to recover                                                                                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create-playlist`             | `status` is `created` on success. Otherwise, `error` gives the code and message.                                                        | `notExecuted` means the request was never sent. With `failed`, YouTube rejected it. Correct the cause before trying again. With `unconfirmed`, check your playlists first. |
| `add-videos-to-playlist`      | `items` reports the status of each input in order. If the operation stopped, `stopReason` gives the code and message.                   | Keep each `added` entry. Check the error on each `failed` entry and verify any `unconfirmed` entry in the playlist. Entries marked `notExecuted` were never sent.          |
| `update-playlist`             | `updated` confirms the edit. Other statuses include an `error`.                                                                         | With `unconfirmed`, open the playlist by ID and check the affected language or visibility.                                                                                 |
| `remove-videos-from-playlist` | `items` reports each distinct `playlistItemId`. `removed` confirms removal. `notFound` means the entry was already absent when checked. | After a stop, keep the completed rows. Use `list-playlist-items` with `match` and the original video IDs to see which selected entry IDs remain.                           |
| `move-playlist-item`          | `moved` includes the confirmed one-based `playlistPosition`. All other statuses have an `error` and omit the position.                  | `notExecuted` means no update was sent. For `failed`, correct YouTube's rejection. For `unconfirmed`, check the exact entry and its current position.                      |
| `delete-playlist`             | `deleted` confirms deletion of the whole playlist. Other statuses include an `error`.                                                   | With `unconfirmed`, check the original playlist ID in your owned playlists or on YouTube. A playlist with the same name can have a different ID.                           |

For additions and removals, a failure confined to one item allows processing to continue. When there are only
individual failures, `isError` is false and `stopReason` is null. An operation-wide stop returns `isError: true`
and preserves completed entries.
For example, if the channel changes after the first of two videos is added, the first stays `added`, the second is
`notExecuted`, and `stopReason.code` is `3210`. Select the intended channel before sending the second video.

After `3304`, cancellation, or disconnection, a write already sent may have taken effect. Reconnect to the channel
used when the call began and check the outcome before you retry. For a creation, check `list-my-playlists`. For an
addition, open the destination using `playlistUrl` if available and count the occurrences of the video.
For example, if two removals were requested and only the first is confirmed, look up the second `playlistItemId`
in the same playlist. Retry just that entry if it is still present and you still want to remove it.
The server sends at most one update for a move. For an unconfirmed move, call `list-playlist-items` with the original
playlist and the original video ID in `match`. Compare the `playlistPosition` of the exact `playlistItemId` you moved
with the intended position.
Several entries can share the same video ID. Check their positions before deciding whether to make a new move.
Changes can take time to appear. Recheck if the results disagree.

## Server configuration (1001–1002)

| Code | Cause                                                           | What to do before restarting the server                                                       |
| ---- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1001 | `YOUTUBE_API_KEY` is unset, empty, or contains only whitespace. | Set the API key in the environment your MCP client uses to start the server, then restart it. |
| 1002 | An HTTP connection setting is invalid.                          | Check `HTTP_PORT`, `HTTP_ALLOWED_HOSTS`, and `HTTP_ALLOWED_ORIGINS`, then restart the server. |

## Inputs and cursors (2001–2011)

Codes `2001`–`2005` apply to one video in `get-video-info` or `add-videos-to-playlist`, and to the entire call in
`list-video-subtitles`, `get-video-transcript`, `analyze-video`,
`list-comment-threads` with a `video` argument, and comment writes.
A `list-playlist-items` search reports invalid `match` references in `inputErrors`.
A cursor is the `nextCursor` string returned on the previous page.

| Code | Cause                                                                                                                             | What to do                                                                                                                       |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 2001 | The input could not be recognized as a video ID or parsed as a URL.                                                               | Pass the original video URL or the 11-character video ID.                                                                        |
| 2002 | The video URL uses an unsupported protocol.                                                                                       | Use an HTTP or HTTPS video URL.                                                                                                  |
| 2003 | The video URL uses an unsupported host.                                                                                           | Use the YouTube video page or a supported short URL.                                                                             |
| 2004 | The video URL uses a path that the host does not support or is missing the video ID.                                              | Copy the video page URL again or pass the video ID directly.                                                                     |
| 2005 | The ID extracted from the URL has an invalid format.                                                                              | Check that it contains exactly 11 ASCII letters, digits, hyphens, or underscores.                                                |
| 2006 | The transcript cursor has an invalid format or position.                                                                          | Pass the transcript page's `nextCursor` unchanged or start again with the original `video`.                                      |
| 2007 | The playlist ID or playlist page URL has an invalid format.                                                                       | Use an ID from `list-my-playlists` or a URL of the form `https://www.youtube.com/playlist?list=ID`.                              |
| 2008 | The playlist cursor is invalid, does not match the tool, channel, or Liked videos playlist, or contains a rejected page token.    | For a Google-connected read, check the active channel. Start again with the first-page arguments for the same tool.              |
| 2009 | The channel reference is not a supported channel ID, @handle or channel URL.                                                      | If you know only the display name, ask for the channel URL.                                                                      |
| 2010 | The comment cursor is invalid, belongs to another tool or viewing channel, or contains a rejected page token.                     | Select the intended channel. Start the same comment tool with its first-page arguments. For later pages, pass only its `cursor`. |
| 2011 | For `analyze-video`, the start is not before the end of the video, or the end is not after the start. Nothing was sent to Gemini. | Choose `startSeconds` and `endSeconds` within the video length shown in the message.                                             |

## search-youtube

For [search-youtube](./tools.md#search-youtube), use the code to decide whether to change the initial search
criteria or retry with the cursor from the previous page.

| Code | Cause                                                                 | What to do                                                                                                                                                                        |
| ---- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2014 | Missing or conflicting criteria, or YouTube rejected a search filter. | Correct the first-page arguments. For example, to find captioned videos, replace `{"types":["playlist"],"videoCaption":"closedCaption"}` with `{"videoCaption":"closedCaption"}`. |
| 2015 | The search cursor is invalid or YouTube rejected its page token.      | Pass the previous search page's `nextCursor` unchanged in `cursor` alone. If that fails, start again with the original criteria.                                                  |

Passing `cursor` with other arguments, such as `pageSize`, triggers an SDK validation error without a server code.
If `channel` is invalid (`2009`) or the handle cannot be resolved (`3235`), check the channel ID, handle, or URL.
A successful page can have an empty `items` array. If even one result lacks a usable type or matching ID,
the whole page fails with `3006`. For quota or rate limits, see `3007` and `3011` below.

## Channel details and subscriptions

[get-channel-info](./tools.md#get-channel-info) and [check-my-subscriptions](./tools.md#check-my-subscriptions)
preserve successful entries in `results`. Invalid references (`2009`) and normal misses (`3235`) alone leave
`isError` false. A failed request or API rejection sets it to true, even when a rejection maps to `3235`.
When a result body is present, check each entry's `error` and correct or retry only the failed inputs.
A subscription status of `unknown` leaves the relationship unresolved.

| Code | Cause                                                                                 | Recovery                                                                          |
| ---- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 2016 | More than ten distinct handles after normalization                                    | Split the input into calls with at most 50 entries and ten distinct handles each. |
| 2017 | Invalid subscription cursor, different active channel, or rejected continuation token | Check the active channel and start over with the first-page settings.             |

Both codes return no result body. The SDK rejects a cursor mixed with other settings before the tool can return `2017`.
A change during the call (`3210`) or a mismatch with the authorized channel (`3211`) also withholds the private result.

## YouTube Data API (3001–3014)

The server calls YouTube to fetch video information, read or write comments and playlists.
It can also call YouTube to select a subtitle language or identify the channel during login.
For the same HTTP status, the code depends on the operation and the reason YouTube returned.
For a write, check the statuses before retrying. An uncertain outcome after sending a write uses `3304`.

| Code | Cause                                                                                                                 | What to do                                                                                                                                                                                                        |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3001 | The API request timed out during communication or while reading a successful response body.                           | Check the connection, wait, and retry the same operation.                                                                                                                                                         |
| 3002 | The server could not complete the network request to the API.                                                         | Check the network connection from the server and retry.                                                                                                                                                           |
| 3003 | The API returned an HTTP error that has no more specific code.                                                        | Check the HTTP status in the message and the operation that failed. HTTP 401 on a channel-authorized read or write uses this code. An API-key read uses `3008`.                                                   |
| 3004 | The server could not read a successful HTTP response body or parse it as JSON.                                        | Retry. If the error persists, report the operation and code.                                                                                                                                                      |
| 3005 | For `analyze-video`, YouTube returned no information for the requested video. Nothing was sent to Gemini.             | Check the video ID or URL. The reason, such as a private or deleted video, cannot be determined. `get-video-info` does not return this code; the corresponding entry has both `result` and `error` set to `null`. |
| 3006 | The API response has an invalid structure or inconsistent values.                                                     | If the code appears in the `error` for one video, you can use the results for the other inputs. If the entire call failed, retry and report the issue if it persists.                                             |
| 3007 | The YouTube API quota has been exceeded.                                                                              | Check the quota for the affected Google Cloud project and retry when quota is available again.                                                                                                                    |
| 3008 | YouTube rejected authentication with the API key.                                                                     | Check the value of `YOUTUBE_API_KEY` on the server and confirm the key is valid.                                                                                                                                  |
| 3009 | The API denied access without a more specific classification, or the API configuration or permissions prevent access. | For the credentials used, check that the YouTube Data API is enabled and review any key restrictions or permissions.                                                                                              |
| 3010 | The YouTube API returned HTTP 5xx.                                                                                    | Wait and retry.                                                                                                                                                                                                   |
| 3011 | YouTube rate-limited the requests.                                                                                    | Reduce the request rate and wait before retrying.                                                                                                                                                                 |
| 3012 | YouTube rejected the requested language code.                                                                         | For `get-video-info`, omit `globalOptions.language` or use a different supported language.                                                                                                                        |
| 3013 | YouTube reported that comments are disabled for the requested target.                                                 | Choose a target with comments enabled. A successful reply page with no visible replies returns `replies: []`. Follow `nextCursor` if present.                                                                     |
| 3014 | YouTube could not find the video, channel, thread, parent comment or reply requested by a comment tool.               | Check the target ID and its visibility to the selected channel. Check thread and parent IDs in the parent listing and the reply ID in the reply listing.                                                          |

A YouTube HTTP 403 that identifies an exhausted quota maps to `3007`. A 403 that identifies a rate limit maps to `3011`.
If YouTube denied access to a particular playlist, the code can be `3206`.
If it rejected authentication or permissions while identifying the channel during login, the code can be `3229`.
An HTTP 403 from the local MCP server's Host or Origin check happens before the server contacts YouTube.
Check the endpoint in the MCP client and the server's HTTP settings.

## Subtitles (3101–3120)

When there are no tracks, [listing subtitles](./tools.md#list-video-subtitles) succeeds with `subtitles: []`.
A [transcript request](./tools.md#get-video-transcript) for the same video returns `3109`.
If tracks exist but all are unavailable or none meet the preferences, the transcript error is `3119`.
Starting in v1.9.0, the server filters out unavailable tracks before selection and no longer returns `3110`.

With `3107`, `3108` or `3120`, the server lacks information needed to answer the request.
Neither tool returns a partial list. The video may still have subtitles.

| Code | Cause                                                                                             | What to do                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 3101 | The server could not prepare yt-dlp to retrieve subtitles.                                        | Check the server's network connection and its permissions to write to the cache and run the executable there.           |
| 3102 | The server could not retrieve the subtitle list.                                                  | Check that the video can be watched without signing in, then retry.                                                     |
| 3103 | The subtitle list data could not be interpreted as a response for the requested video.            | Check the video ID and report the code if the error recurs.                                                             |
| 3104 | The server could not determine the video's live status.                                           | Wait and retry.                                                                                                         |
| 3105 | The stream is scheduled or live.                                                                  | Try again after the stream ends and the archive is available.                                                           |
| 3106 | YouTube is still processing the archive of a completed stream.                                    | Try again after processing finishes.                                                                                    |
| 3107 | A subtitle list needed to determine availability is missing.                                      | Treat availability as unknown and retry if needed.                                                                      |
| 3108 | The server could not determine which entries in the subtitle list are eligible.                   | Treat availability as unknown and report the code if the error recurs.                                                  |
| 3109 | The initial transcript request confirmed there are no tracks.                                     | Tell the user there were no uploader subtitles or original automatic captions.                                          |
| 3111 | The server could not retrieve the selected subtitle text.                                         | Wait and retry with the original `video`.                                                                               |
| 3112 | Standard output or standard error from the subtitle command exceeded its limit.                   | The message identifies the stage (listing tracks or downloading the text) and the output stream involved.               |
| 3113 | The downloaded WebVTT file exceeds the input size limit.                                          | Tell the user the subtitles for this video exceed the file size limit.                                                  |
| 3114 | The WebVTT document is malformed.                                                                 | Wait and fetch the subtitles again. If the error recurs, report the code.                                               |
| 3115 | The server could not fit one transcript page within the response limit.                           | Report the video and code. The transcript tool has no page size setting.                                                |
| 3116 | The transcript exceeds the storage capacity for a single result.                                  | Tell the user the server cannot keep the complete transcript for subsequent requests, so it cannot return a page.       |
| 3117 | The server no longer holds the transcript referenced by the cursor.                               | Start again with the original `video`. The result may have expired or been removed after a restart or to free up space. |
| 3118 | A subtitle list or transcript request reached its 50-second deadline, including first-time setup. | Check the connection and the stage the request had reached, then retry.                                                 |
| 3119 | Tracks exist but no download candidate matches the request.                                       | Review `status` and `unavailableReason` in the full list in this response and adjust the language or type.              |
| 3120 | The provider reported missing languages for a required subtitle type.                             | The list is incomplete. Wait and retry.                                                                                 |

## Google connections, playlists, and comments (3201–3237)

The connection and credential-store errors below apply when a tool uses the selected Google channel.
Both comment listings and all four comment writes use that channel's `youtube.force-ssl` grant,
including for published comments on public videos.
`list-playlist-items` first reads with the API key. Public and unlisted playlists readable with the key need no login.
Only when YouTube reports `403 / playlistItemsNotAccessible` or `404 / playlistNotFound` on the first page does the
server try that page once with the selected channel. Later pages use the original authentication method.
If this attempt requires login, `3201` alone cannot tell you whether the playlist exists or is private.
“Terminal” means the authentication commands run on the system that hosts the server.
`auth login` is short for `youtube-mcp-server auth login`.
Use `auth use` to select the active channel and `auth logout` to disconnect all registered channels.

### Connection state, credential store, and playlist access

| Code | Meaning and where it occurs                                                                                                                        | What to do                                                                                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3201 | No usable channel is registered (channel-authorized tools or terminal).                                                                            | Run the login command shown in the message. Specify the client configuration JSON file on first login. If the configuration is already stored, use `auth login`. |
| 3202 | Google rejected the stored refresh token (channel-authorized tools or terminal).                                                                   | Reconnect the affected channel with `auth login`.                                                                                                                |
| 3203 | The credential store is locked (channel-authorized tools or terminal).                                                                             | Unlock the OS credential store used by the server and retry the same operation.                                                                                  |
| 3204 | The server could not read or write the credential store or acquire the exclusive lock needed for an update (channel-authorized tools or terminal). | Wait for any other update to finish, check that the OS credential store is available and accessible, then retry.                                                 |
| 3205 | The server could not identify exactly one channel during login or a Liked videos lookup.                                                           | Check the intended account and channel and reconnect if needed.                                                                                                  |
| 3206 | The requested playlist could not be found, or YouTube does not permit or support retrieving its items (playlist reads).                            | Check the playlist ID or URL and the active channel. This code alone cannot establish whether the playlist exists or who can see it.                             |
| 3207 | The server could not interpret a stored connection record (channel-authorized tools or terminal).                                                  | Check the server version and report the code if the problem persists.                                                                                            |
| 3208 | Login was interrupted (login).                                                                                                                     | To connect the account, restart login from the beginning.                                                                                                        |
| 3209 | A logout that disconnects all channels is in progress (channel-authorized tools or terminal).                                                      | Finish `auth logout`, then run `auth login` for any channel you want to use again.                                                                               |
| 3210 | The active channel or its registration changed during the operation (channel-authorized tools or terminal).                                        | Select the intended channel. Restart comment reads from the first page. For an interrupted batch, check entries in the original playlist.                        |
| 3211 | The authorization does not match the registration for the requested channel (channel-authorized tools or terminal).                                | Select the intended channel and repeat login.                                                                                                                    |

### Login, token refresh, channel selection, and logout

| Code | Meaning and where it occurs                                                                                             | What to do                                                                                                               |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 3212 | The first login is missing the client configuration file argument (login).                                              | Pass `--client-file <path>` with the path to the desktop app's OAuth client configuration JSON file.                     |
| 3213 | A client configuration file was supplied again after the configuration was stored (login).                              | Log in again without `--client-file`.                                                                                    |
| 3214 | The server could not read the specified configuration file (login).                                                     | Check the file path and read permissions.                                                                                |
| 3215 | The file has an invalid character encoding, invalid JSON, or unexpected content (login).                                | Obtain a fresh OAuth client configuration JSON file for a Google desktop app.                                            |
| 3216 | The server could not prepare the consent request or URL (login).                                                        | Restart login. If the problem persists, report the code.                                                                 |
| 3217 | The local listener that receives the browser's consent response failed (login).                                         | Check that the browser can reach the listener on the machine running the command, then retry.                            |
| 3218 | The consent URL could not be displayed in the terminal (login).                                                         | Check the terminal output destination, then retry.                                                                       |
| 3219 | The consent response is invalid or could not be matched to the current request (login).                                 | Restart login and use the newly displayed consent URL.                                                                   |
| 3220 | The consent screen returned an access denial (login).                                                                   | If you want to grant access, restart login.                                                                              |
| 3221 | Google could not complete authorization (login).                                                                        | Restart login. If it still fails, check the OAuth client configuration.                                                  |
| 3222 | The local listener timed out before the consent response reached the terminal (login).                                  | Restart login and complete the process on the new consent screen.                                                        |
| 3223 | The authorization code could not be exchanged for tokens (login).                                                       | Restart login to obtain a new authorization code.                                                                        |
| 3224 | Refreshing a stored authorization or checking its permissions failed (channel-authorized tools or login).               | Check the connection and retry the original operation. Refresh token revocation cannot be inferred from this code alone. |
| 3225 | Token exchange, refresh, or permission verification timed out (channel-authorized tools or login).                      | Check the connection and retry the original operation.                                                                   |
| 3226 | The server could not use the structure or expiry information in the token response (channel-authorized tools or login). | Retry the original operation and report the code if the problem persists.                                                |
| 3227 | The YouTube read permission could not be confirmed (channel-authorized tools or login).                                 | Reconnect the intended channel and grant the YouTube access requested at login.                                          |
| 3228 | The server did not obtain a usable refresh token for the intended channel (login).                                      | Log in again with the intended channel and grant access.                                                                 |
| 3229 | YouTube rejected the credentials or permissions during the channel check (login).                                       | Check the selected account and the YouTube API settings for the OAuth app, then restart login.                           |
| 3230 | Selection of the active channel was interrupted (`auth use`).                                                           | Run `auth use` again when you want to switch channels.                                                                   |
| 3231 | The server could not confirm that Google revoked the tokens (logout).                                                   | Check the connection and rerun `auth logout` to finish the remaining revocations.                                        |
| 3232 | Logout was interrupted before all channels were disconnected (logout).                                                  | Run `auth logout` again to finish.                                                                                       |

### Write access, Liked videos, public channels, and comment access

| Code | Cause                                                                                              | What to do                                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 3233 | The selected channel has no verified write permission.                                             | Run `auth login` for that channel and grant read and write access. A valid read-only grant still permits playlist reads.                  |
| 3234 | YouTube identified the channel but supplied no Liked videos playlist ID to `list-my-liked-videos`. | Check Liked videos on YouTube for that channel. The number of liked videos is unknown.                                                    |
| 3235 | YouTube could not find the public channel or reported that it was closed or suspended.             | Read the reason. For a missing channel, confirm its ID, @handle or URL. For a closed or suspended channel the public list is unavailable. |
| 3236 | The selected channel has no verified `youtube.force-ssl` grant for reading comments.               | Run `auth login` as the server's OS user, select the same channel, and grant the requested access.                                        |
| 3237 | The selected channel differs from `expectedActiveChannelId` on receipt.                            | No write was sent. Check `list-connected-channels`, switch with `auth use` if necessary and obtain fresh approval.                        |

A successful `list-channel-playlists` call can return an empty `playlists` array and a `nextCursor`.
Follow the cursor until it is null. If no public playlists appeared on any page, the public count is zero.
An error such as `3235` means the list could not be retrieved.

## Playlist writes (3301–3311)

| Code | Cause                                                                                                                                                  | What to do                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3301 | YouTube rejected one video. The message distinguishes a missing video, a video already in the playlist, or a video in another series playlist.         | Check the affected input and its message. The tool continues with later videos.                                                                           |
| 3302 | The destination could not be verified as a playlist created by the selected channel or its Liked videos playlist, or YouTube rejected the destination. | Check the playlist ID, owner, access and capacity. Watch Later is unsupported. If the playlist was just created, check that it appears in your playlists. |
| 3303 | YouTube rejected creation because the title was missing, the playlist details were invalid, or the channel reached its playlist limit.                 | Check the returned reason and correct the title or details, or check the channel limit.                                                                   |
| 3304 | YouTube may have applied a write, but the server could not confirm the result.                                                                         | Check the affected playlist or entry IDs as described under [Recovering a playlist write](#recovering-a-playlist-write) before deciding whether to retry. |
| 3305 | The management tool could not confirm an ordinary playlist owned by the selected channel, or YouTube rejected access to the target.                    | Check the channel and playlist ID using `list-my-playlists`. Liked videos and Watch Later are outside the scope of these management tools.                |
| 3306 | YouTube reported that the entry no longer existed when its deletion was sent.                                                                          | This entry has `status: "failed"`. Check the other rows for their own results.                                                                            |
| 3307 | YouTube rejected the submitted playlist title or metadata.                                                                                             | Check the title and description for the intended language before submitting a corrected edit.                                                             |
| 3308 | YouTube rejected the edit because the playlist version had changed (HTTP 412).                                                                         | Read the current settings and decide whether the change is still needed. The tool sends the update only once.                                             |
| 3309 | The requested language edit needs more input. The update was not sent.                                                                                 | Supply the field named in the message and repeat the edit.                                                                                                |
| 3310 | YouTube rejected the submitted move (`failed`).                                                                                                        | If manual order is required, enable it on YouTube. For a rejected position or missing entry, re-read the list and check the position and entry ID.        |
| 3311 | The move was not sent (`notExecuted`). The destination exceeds the item count, or the entry is missing or belongs to another playlist.                 | Read the target playlist. Select its exact `playlistItemId` and a position from 1 to the item count. An empty playlist has no entry to move.              |

For `3309`, adding a translation to a playlist with no original language set requires `originalLanguage`.
Adding a new translation requires its `title`. If the translation becoming the original has no usable title,
supply a `title` containing a non-whitespace character. Omit `targetLanguage` or set it to `originalLanguage`.

## Video analysis (3401–3411)

These codes report a failed `analyze-video` call.
`3401` and `3411` are returned before any request is sent to Gemini.
Gemini may charge for a call even after it times out (`3407`) or is canceled.
For specifying the range and continuing, see the [tool reference](./tools.md#analyze-video).

| Code | Cause                                                                                                                              | What to do                                                                                                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 3401 | The server has no Gemini API key (`YOUTUBE_MCP_GEMINI_API_KEY`).                                                                   | Set the key in the server's environment variables and restart the server. Other tools work without the key.                                                                                                  |
| 3402 | Gemini rejected the key. The key is invalid or blocked.                                                                            | Check the value of `YOUTUBE_MCP_GEMINI_API_KEY`, and create a new key if it is invalid.                                                                                                                      |
| 3403 | The Gemini usage limit or prepaid balance has been used up, or billing or free-tier verification is required.                      | Check the limits and billing status of the Google project that issued the key.                                                                                                                               |
| 3404 | The Gemini request limit was exceeded. Per-minute and daily limits are not distinguished.                                          | Wait and try again. A daily limit can take several hours to reset.                                                                                                                                           |
| 3405 | Gemini did not accept the video. Gemini accepts only public videos and may reject unlisted, private, members-only, or live videos. | Specify a public video. If every video fails, check the key and its billing status.                                                                                                                          |
| 3406 | Gemini rejected the request. The same request fails again.                                                                         | If the range starts in the last few seconds of the video, start earlier. Otherwise, check that `YOUTUBE_MCP_GEMINI_MODEL` names an available model that accepts video, or unset it to use the default model. |
| 3407 | Gemini did not answer within 50 seconds.                                                                                           | Narrow the range, or lower `fps` or `mediaResolution`, then try again.                                                                                                                                       |
| 3408 | The request to Gemini could not be completed.                                                                                      | Check the server's network connection and try again later.                                                                                                                                                   |
| 3409 | Gemini did not complete the analysis, for example with HTTP 5xx or another failure without a specific code.                        | Try again later.                                                                                                                                                                                             |
| 3410 | Gemini returned a response in an unexpected format.                                                                                | Try again.                                                                                                                                                                                                   |
| 3411 | YouTube did not report the video length, so the analysis range cannot be determined.                                               | For a live or upcoming stream, try again after it ends.                                                                                                                                                      |

YouTube can report a video 1 second longer than the player shows.
Gemini rejects a range that starts in that last second, so the call returns `3406`.

## Comment writes

For [posts](./tools.md#post-comment), replies, edits and deletions, check for
`structuredContent` even when `isError` is true. If the video reference cannot be normalized, the error is
text-only. When a result body exists, `requestedTarget` lists requested IDs. It does not prove creation.
Use `status` together with `error.code`.

| Status        | What happened and what to do                                                                                                            |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `notExecuted` | No write was sent. Check the channel, target and permissions. `3237` means a mismatch on receipt, `3210` a change during the operation. |
| `failed`      | YouTube refused the request. Comments are disabled for `3013`. For `3607` check the message and revise the text or operation.           |
| `unconfirmed` | The action may have taken effect. Read the `3606` message and check YouTube. Do not retry automatically.                                |

| Code | Cause                                                                          | What to do                                                                                              |
| ---- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 3601 | The video, thread, parent, reply or type does not match.                       | Take IDs from the same parent row. Use the reply's own ID to edit or delete it.                         |
| 3602 | Another channel authored the comment.                                          | Check your posting identity. Even video owners cannot change another author's comment with these tools. |
| 3603 | The author ID could not be verified.                                           | Check the author on YouTube. A display name alone is insufficient.                                      |
| 3604 | The channel cannot reply to this parent.                                       | Check the target and whether replies are allowed.                                                       |
| 3605 | The comment has an image or GIF.                                               | This tool cannot edit it. Check the options on YouTube.                                                 |
| 3606 | Lost connection, missing ID, mismatched edited text or other uncertain result. | Verify the effect first. For an edit, review `returnedText` with the user if it is a string.            |
| 3607 | YouTube rejected the text or operation.                                        | Check the text, target and action in light of the message. Get approval for any changes.                |

A cancelled call without a response may also have reached YouTube.
A held post is absent from public listings, so a missing row alone cannot establish that a write failed.

## Server, MCP, and HTTP failures (9001–9003)

| Code | Where it appears and what it means                                                                                   | What to do                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 9001 | A tool failure response, an authentication command, or the server log reports an unexpected error during processing. | Identify the operation. If it fails repeatedly, report the server version, operation, and code.                    |
| 9002 | The server log records a failure during MCP connection, execution, or shutdown.                                      | Check the client connection and server logs.                                                                       |
| 9003 | The server log records a failure while starting, running, or closing the HTTP listener.                              | For a startup failure, check whether the port is in use. For a later failure, check the server logs for that time. |
