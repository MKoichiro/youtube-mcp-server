# Error codes and recovery

[日本語](./ja/errors.md)

Use this guide to interpret the error codes in the v1.1.0 development build of YouTube MCP Server.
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
| One subtitle segment                   | The affected entry in `segments` contains `error.message` on an otherwise successful page.        | The explanation has no numeric code. Other segments and any values the server could read from the affected segment remain available. |
| Authentication command in a terminal   | `auth login`, `auth use`, and `auth logout` write a message ending in `[code]` to standard error. | Carry out the recovery steps in the terminal.                                                                                        |
| Server startup, connection, or runtime | The JSON log on the server's standard error contains `error.code`.                                | Even if you cannot call a tool, you can check the terminal where you started the server or the server logs in your MCP client.       |

The MCP SDK rejects argument types and keys that do not match the input schema. Such errors have no application code.
For example, a transcript request containing both `video` and `cursor` fails validation.
Send only `video` for the first page or only `cursor` for the next page.
The same validation rejects an addition with zero videos or more than ten before any write is sent.

### Recovering a playlist write

The two write tools return the same result in `structuredContent` and as JSON in `content[0].text` when an outcome
is available, including when `isError` is true. If `add-videos-to-playlist` cannot parse the destination ID or URL,
it sends no additions and returns only the text error (`2007`).

| Tool                     | Where to find the outcome                                                                                             | How to recover                                                                                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create-playlist`        | `status` is `created` on success. Otherwise, `error` gives the code and message.                                      | `notExecuted` means the request was never sent. With `failed`, YouTube rejected it. Correct the cause before trying again. With `unconfirmed`, check your playlists first. |
| `add-videos-to-playlist` | `items` reports the status of each input in order. If the operation stopped, `stopReason` gives the code and message. | Keep each `added` entry. Check the error on each `failed` entry and verify any `unconfirmed` entry in the playlist. Entries marked `notExecuted` were never sent.          |

An individual video can fail while the next video is added. If only individual videos failed, `isError` is false and
`stopReason` is null, even if every video failed. An operation-wide stop returns `isError: true` and preserves
completed entries.
For example, if the channel changes after the first of two videos is added, the first stays `added`, the second is
`notExecuted`, and `stopReason.code` is `3210`. Select the intended channel before sending the second video.

After `3304` or a cancellation or disconnection with no result, a write already sent may have taken effect.
The server sends no further additions once it receives the cancellation or detects the disconnection.
Check the channel used when the call began. For creation, look in `list-my-playlists` or your playlists on YouTube.
For additions, open the destination playlist using `playlistUrl` if available and check the videos and their counts.
YouTube can store the same video more than once, and changes may take time to appear.
Check again if necessary, then submit only the creations or additions you can confirm are still needed.

## Server configuration (1001–1002)

| Code | Cause                                                           | What to do before restarting the server                                                       |
| ---- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1001 | `YOUTUBE_API_KEY` is unset, empty, or contains only whitespace. | Set the API key in the environment your MCP client uses to start the server, then restart it. |
| 1002 | An HTTP connection setting is invalid.                          | Check `HTTP_PORT`, `HTTP_ALLOWED_HOSTS`, and `HTTP_ALLOWED_ORIGINS`, then restart the server. |

## Inputs and cursors (2001–2008)

Codes `2001`–`2005` apply to one video in `get-video-info` or `add-videos-to-playlist`, and to the entire call in
`get-video-transcript`.
A cursor is the `nextCursor` string returned on the previous page.

| Code | Cause                                                                                                                          | What to do                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 2001 | The input could not be recognized as a video ID or parsed as a URL.                                                            | Pass the original video URL or the 11-character video ID.                                                           |
| 2002 | The video URL uses an unsupported protocol.                                                                                    | Use an HTTP or HTTPS video URL.                                                                                     |
| 2003 | The video URL uses an unsupported host.                                                                                        | Use the YouTube video page or a supported short URL.                                                                |
| 2004 | The video URL uses a path that the host does not support or is missing the video ID.                                           | Copy the video page URL again or pass the video ID directly.                                                        |
| 2005 | The ID extracted from the URL has an invalid format.                                                                           | Check that it contains exactly 11 ASCII letters, digits, hyphens, or underscores.                                   |
| 2006 | The transcript cursor has an invalid format or position.                                                                       | Pass the transcript page's `nextCursor` unchanged or start again with the original `video`.                         |
| 2007 | The playlist ID or playlist page URL has an invalid format.                                                                    | Use an ID from `list-my-playlists` or a URL of the form `https://www.youtube.com/playlist?list=ID`.                 |
| 2008 | The playlist cursor is invalid, does not match the tool, channel, or Liked videos playlist, or contains a rejected page token. | For a Google-connected read, check the active channel. Start again with the first-page arguments for the same tool. |

## YouTube Data API (3001–3012)

The server calls YouTube to fetch video information and to read or write playlists.
It can also call YouTube to select a subtitle language or identify the channel during login.
For the same HTTP status, the code depends on the operation and the reason YouTube returned.
For a write, check the statuses before retrying. An uncertain outcome after sending a write uses `3304`.

| Code | Cause                                                                                                                 | What to do                                                                                                                                                               |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 3001 | The API request timed out during communication or while reading a successful response body.                           | Check the connection, wait, and retry the same operation.                                                                                                                |
| 3002 | The server could not complete the network request to the API.                                                         | Check the network connection from the server and retry.                                                                                                                  |
| 3003 | The API returned an HTTP error that has no more specific code.                                                        | Check the HTTP status in the message and the operation that failed. A playlist read with channel authorization uses this code for HTTP 401. An API-key read uses `3008`. |
| 3004 | The server could not read a successful HTTP response body or parse it as JSON.                                        | Retry. If the error persists, report the operation and code.                                                                                                             |
| 3005 | Retired code for an unavailable video.                                                                                | When a successful API response omits a requested video, the corresponding entry has both `result` and `error` set to `null`.                                             |
| 3006 | The API response has an invalid structure or inconsistent values.                                                     | If the code appears in the `error` for one video, you can use the results for the other inputs. If the entire call failed, retry and report the issue if it persists.    |
| 3007 | The YouTube API quota has been exceeded.                                                                              | Check the quota for the affected Google Cloud project and retry when quota is available again.                                                                           |
| 3008 | YouTube rejected authentication with the API key.                                                                     | Check the value of `YOUTUBE_API_KEY` on the server and confirm the key is valid.                                                                                         |
| 3009 | The API denied access without a more specific classification, or the API configuration or permissions prevent access. | For the credentials used, check that the YouTube Data API is enabled and review any key restrictions or permissions.                                                     |
| 3010 | The YouTube API returned HTTP 5xx.                                                                                    | Wait and retry.                                                                                                                                                          |
| 3011 | YouTube rate-limited the requests.                                                                                    | Reduce the request rate and wait before retrying.                                                                                                                        |
| 3012 | YouTube rejected the requested language code.                                                                         | For `get-video-info`, omit `globalOptions.language` or use a different supported language.                                                                               |

A YouTube HTTP 403 that identifies an exhausted quota maps to `3007`. A 403 that identifies a rate limit maps to `3011`.
If YouTube denied access to a particular playlist, the code can be `3206`.
If it rejected authentication or permissions while identifying the channel during login, the code can be `3229`.
An HTTP 403 from the local MCP server's Host or Origin check happens before the server contacts YouTube.
Check the endpoint in the MCP client and the server's HTTP settings.

## Subtitles (3101–3118)

These codes apply to the entire `get-video-transcript` call.
Codes `3107` and `3108` leave subtitle availability unknown.
With `3109`, the server checked the list and found no eligible subtitles.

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
| 3109 | The server checked the list and found no eligible subtitles.                                      | Tell the user that no subtitles could be found for retrieval.                                                           |
| 3110 | The selected subtitle track has no downloadable WebVTT format.                                    | Tell the user that timestamped text is unavailable for that track.                                                      |
| 3111 | The server could not retrieve the selected subtitle text.                                         | Wait and retry with the original `video`.                                                                               |
| 3112 | Standard output or standard error from the subtitle command exceeded its limit.                   | The message identifies the stage (listing tracks or downloading the text) and the output stream involved.               |
| 3113 | The downloaded WebVTT file exceeds the input size limit.                                          | Tell the user the subtitles for this video exceed the file size limit.                                                  |
| 3114 | The WebVTT document is malformed.                                                                 | Wait and fetch the subtitles again. If the error recurs, report the code.                                               |
| 3115 | The server could not fit one transcript page within the response limit.                           | Report the video and code. The transcript tool has no page size setting.                                                |
| 3116 | The transcript exceeds the storage capacity for a single result.                                  | Tell the user the server cannot keep the complete transcript for subsequent requests, so it cannot return a page.       |
| 3117 | The server no longer holds the transcript referenced by the cursor.                               | Start again with the original `video`. The result may have expired or been removed after a restart or to free up space. |
| 3118 | The transcript request reached its 50-second deadline, including any first-time executable setup. | Check the connection and the stage the request had reached, then retry.                                                 |

## Google connections and playlists (3201–3234)

The connection and credential-store errors below apply when a playlist tool uses the selected Google channel.
`list-playlist-items` first reads with the API key. Public and unlisted playlists readable with the key need no login.
Only when YouTube reports `403 / playlistItemsNotAccessible` or `404 / playlistNotFound` on the first page does the
server try that page once with the selected channel. Later pages use the original authentication method.
If this attempt requires login, `3201` alone cannot tell you whether the playlist exists or is private.
“Terminal” means the authentication commands run on the system that hosts the server.
`auth login` is short for `youtube-mcp-server auth login`.
Use `auth use` to select the active channel and `auth logout` to disconnect all registered channels.

### Connection state, credential store, and playlist access

| Code | Meaning and where it occurs                                                                                                              | What to do                                                                                                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3201 | No usable channel is registered (playlist tools or terminal).                                                                            | Run the login command shown in the message. Specify the client configuration JSON file on first login. If the configuration is already stored, use `auth login`. |
| 3202 | Google rejected the stored refresh token (playlist tools or terminal).                                                                   | Reconnect the affected channel with `auth login`.                                                                                                                |
| 3203 | The credential store is locked (playlist tools or terminal).                                                                             | Unlock the OS credential store used by the server and retry the same operation.                                                                                  |
| 3204 | The server could not read or write the credential store or acquire the exclusive lock needed for an update (playlist tools or terminal). | Wait for any other update to finish, check that the OS credential store is available and accessible, then retry.                                                 |
| 3205 | The server could not identify exactly one channel during login or a Liked videos lookup.                                                 | Check the intended account and channel and reconnect if needed.                                                                                                  |
| 3206 | The requested playlist could not be found, or YouTube does not permit or support retrieving its items (playlist reads).                  | Check the playlist ID or URL and the active channel. This code alone cannot establish whether the playlist exists or who can see it.                             |
| 3207 | The server could not interpret a stored connection record (playlist tools or terminal).                                                  | Check the server version and report the code if the problem persists.                                                                                            |
| 3208 | Login was interrupted (login).                                                                                                           | To connect the account, restart login from the beginning.                                                                                                        |
| 3209 | A logout that disconnects all channels is in progress (playlist tools or terminal).                                                      | Finish `auth logout`, then run `auth login` for any channel you want to use again.                                                                               |
| 3210 | The active channel or its registration changed during the operation (playlist tools or terminal).                                        | Check the intended channel. For an addition, keep the completed entries and resume with only the outstanding videos.                                             |
| 3211 | The authorization does not match the registration for the requested channel (playlist tools or terminal).                                | Select the intended channel and repeat login.                                                                                                                    |

### Login, token refresh, channel selection, and logout

| Code | Meaning and where it occurs                                                                                   | What to do                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 3212 | The first login is missing the client configuration file argument (login).                                    | Pass `--client-file <path>` with the path to the desktop app's OAuth client configuration JSON file.                     |
| 3213 | A client configuration file was supplied again after the configuration was stored (login).                    | Log in again without `--client-file`.                                                                                    |
| 3214 | The server could not read the specified configuration file (login).                                           | Check the file path and read permissions.                                                                                |
| 3215 | The file has an invalid character encoding, invalid JSON, or unexpected content (login).                      | Obtain a fresh OAuth client configuration JSON file for a Google desktop app.                                            |
| 3216 | The server could not prepare the consent request or URL (login).                                              | Restart login. If the problem persists, report the code.                                                                 |
| 3217 | The local listener that receives the browser's consent response failed (login).                               | Check that the browser can reach the listener on the machine running the command, then retry.                            |
| 3218 | The consent URL could not be displayed in the terminal (login).                                               | Check the terminal output destination, then retry.                                                                       |
| 3219 | The consent response is invalid or could not be matched to the current request (login).                       | Restart login and use the newly displayed consent URL.                                                                   |
| 3220 | The consent screen returned an access denial (login).                                                         | If you want to grant access, restart login.                                                                              |
| 3221 | Google could not complete authorization (login).                                                              | Restart login. If it still fails, check the OAuth client configuration.                                                  |
| 3222 | The local listener timed out before the consent response reached the terminal (login).                        | Restart login and complete the process on the new consent screen.                                                        |
| 3223 | The authorization code could not be exchanged for tokens (login).                                             | Restart login to obtain a new authorization code.                                                                        |
| 3224 | Refreshing a stored authorization or checking its permissions failed (playlist tools or login).               | Check the connection and retry the original operation. Refresh token revocation cannot be inferred from this code alone. |
| 3225 | Token exchange, refresh, or permission verification timed out (playlist tools or login).                      | Check the connection and retry the original operation.                                                                   |
| 3226 | The server could not use the structure or expiry information in the token response (playlist tools or login). | Retry the original operation and report the code if the problem persists.                                                |
| 3227 | The YouTube read permission could not be confirmed (playlist tools or login).                                 | Reconnect the intended channel and grant the YouTube access requested at login.                                          |
| 3228 | The server did not obtain a usable refresh token for the intended channel (login).                            | Log in again with the intended channel and grant access.                                                                 |
| 3229 | YouTube rejected the credentials or permissions during the channel check (login).                             | Check the selected account and the YouTube API settings for the OAuth app, then restart login.                           |
| 3230 | Selection of the active channel was interrupted (`auth use`).                                                 | Run `auth use` again when you want to switch channels.                                                                   |
| 3231 | The server could not confirm that Google revoked the tokens (logout).                                         | Check the connection and rerun `auth logout` to finish the remaining revocations.                                        |
| 3232 | Logout was interrupted before all channels were disconnected (logout).                                        | Run `auth logout` again to finish.                                                                                       |

### Write access and Liked videos

| Code | Cause                                                                                              | What to do                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3233 | Write access was not granted for the selected channel (write tool or login).                       | Run `auth login` in the v1.1.0 development build for the same channel and grant the requested access. A valid v1.0.0 read-only grant can still be used for reads. |
| 3234 | YouTube identified the channel but supplied no Liked videos playlist ID to `list-my-liked-videos`. | Check Liked videos on YouTube for that channel. The number of liked videos is unknown.                                                                            |

## Playlist writes (3301–3304)

| Code | Cause                                                                                                                                                  | What to do                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3301 | YouTube rejected one video. The message distinguishes a missing video, a video already in the playlist, or a video in another series playlist.         | Check the affected input and its message. The tool continues with later videos.                                                                           |
| 3302 | The destination could not be verified as a playlist created by the selected channel or its Liked videos playlist, or YouTube rejected the destination. | Check the playlist ID, owner, access and capacity. Watch Later is unsupported. If the playlist was just created, check that it appears in your playlists. |
| 3303 | YouTube rejected creation because the title was missing, the playlist details were invalid, or the channel reached its playlist limit.                 | Check the returned reason and correct the title or details, or check the channel limit.                                                                   |
| 3304 | A write was sent but its outcome could not be confirmed, for example after a timeout, HTTP 5xx, or a response missing the new ID.                      | The server does not resend the write. For creation check your playlists. For an addition open the destination and verify the entries before retrying.     |

## Server, MCP, and HTTP failures (9001–9003)

| Code | Where it appears and what it means                                                                                   | What to do                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 9001 | A tool failure response, an authentication command, or the server log reports an unexpected error during processing. | Identify the operation. If it fails repeatedly, report the server version, operation, and code.                    |
| 9002 | The server log records a failure during MCP connection, execution, or shutdown.                                      | Check the client connection and server logs.                                                                       |
| 9003 | The server log records a failure while starting, running, or closing the HTTP listener.                              | For a startup failure, check whether the port is in use. For a later failure, check the server logs for that time. |
