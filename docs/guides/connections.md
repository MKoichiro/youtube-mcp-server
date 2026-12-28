# Connect on Windows or WSL2 and authorize Google access

[日本語](./ja/connections.md)

The `npx` commands below run the v1.9.0 npm package.
See the [tool reference](./tools.md) for each tool's inputs and results.
For earlier connection guides, see [v1.8.0][connections-v18], [v1.7.0][connections-v17], [v1.6.0][connections-v16],
[v1.4.0][connections-v14], [v1.3.0][connections-v13], [v1.2.0][connections-v12], [v1.1.0][connections-v11],
or [v1.0.0][connections-v10].

[connections-v18]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.8.0/docs/guides/connections.md
[connections-v17]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.7.0/docs/guides/connections.md
[connections-v16]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.6.0/docs/guides/connections.md
[connections-v14]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.4.0/docs/guides/connections.md
[connections-v13]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.3.0/docs/guides/connections.md
[connections-v12]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.2.0/docs/guides/connections.md
[connections-v11]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.1.0/docs/guides/connections.md
[connections-v10]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.0.0/docs/guides/connections.md

## Choose where to run the server

If the server runs on Windows, use Node.js and npm installed on Windows.
If it runs in WSL2, use Node.js and npm installed inside WSL2.
The server requires Node.js 24.x or 26 and later.
Run `node --version` in the environment that starts the server to check its version.
The commands below use `npx` to download and run the package in that environment.
The `-y` option skips the download prompt.
For a client configuration example, see the [README](../../README.md#connect-an-mcp-client-with-npx).

To start the server, set `YOUTUBE_API_KEY` to a key from a project with YouTube Data API v3 enabled.
To use `analyze-video`, also set a Gemini API key in `YOUTUBE_MCP_GEMINI_API_KEY`.
Both subtitle tools need a user cache where the server can save and run `yt-dlp`.
The first download also requires access to GitHub Releases.

| What you want to access                                                                     | Tools                                                                  | Google access required                                                                 |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Search for public videos, channels, and playlists                                           | `search-youtube`                                                       | None. The server uses `YOUTUBE_API_KEY` even when a channel is connected.              |
| Public video information                                                                    | `get-video-info`                                                       | None                                                                                   |
| Public subtitle listings and transcripts                                                    | `list-video-subtitles`, `get-video-transcript`                         | None                                                                                   |
| Public playlists belonging to a channel                                                     | `list-channel-playlists`                                               | None. The server uses the API key, even when a channel is connected.                   |
| Items in a public or unlisted playlist with a known URL or ID                               | `list-playlist-items`                                                  | None if YouTube allows the API key to read the playlist.                               |
| Your own playlists, liked videos, or private playlist items                                 | `list-my-playlists`, `list-my-liked-videos`, `list-playlist-items`     | Read access for the active channel                                                     |
| Create a playlist or add videos to one of your playlists                                    | `create-playlist`, `add-videos-to-playlist`                            | Read and write access for the active channel                                           |
| Edit or delete a playlist created by the active channel, or remove selected entries from it | `update-playlist`, `delete-playlist`, `remove-videos-from-playlist`    | Read and write access for the owning channel                                           |
| Read published top-level comments or replies                                                | `list-comment-threads`, `list-comment-replies`                         | `youtube.force-ssl` for the active viewing channel, including for public videos        |
| Public channel details                                                                      | `get-channel-info`                                                     | No login. Uses the server API key.                                                     |
| Active channel details and subscriptions                                                    | `get-my-channel-info`, `list-my-subscriptions`                         | Read access for the active channel                                                     |
| Targeted subscription checks                                                                | `check-my-subscriptions`                                               | Read access for the active channel. Handle and existence lookups also use the API key. |
| Check linked identities                                                                     | `list-connected-channels`                                              | IDs from the local store and public titles via API key. Empty before linking.          |
| Post, reply, edit or delete your own comments                                               | `post-comment`, `reply-to-comment`, `update-comment`, `delete-comment` | `youtube.force-ssl` for the posting channel                                            |
| Move one entry within your manually ordered playlist                                        | `move-playlist-item`                                                   | `youtube.force-ssl` for the owning channel                                             |
| Analyze the video and audio of a public video                                               | `analyze-video`                                                        | None. Needs a Gemini API key.                                                          |

When you give `list-playlist-items` a playlist URL or ID, it tries the first page with the API key. If YouTube reports
that the items are inaccessible or that the playlist was not found, the server tries the same page once using the
active channel's authorization. API key errors and quota limits return directly.

Google login needs a desktop OAuth client configuration JSON file, a browser for consent, and a credential store
for the OS user that runs the server. Windows and WSL2 have separate credential stores.
If you use channel-authorized tools in both environments, run Google login in each.

### Check your subscriptions

An existing read grant for the active channel lets you inspect its details, list its subscriptions,
and check individual subscriptions. No additional environment variable is required.

1. Use [list-connected-channels](./tools.md#list-connected-channels) to find your linked identities and `activeChannelId`.
2. To change the subscriber, run `auth use` in the server environment and select the intended channel.
3. Call [list-my-subscriptions](./tools.md#list-my-subscriptions) to read its subscriptions.
   After switching, start at the first page and discard the previous channel's cursor.

To check specific channels, use [check-my-subscriptions](./tools.md#check-my-subscriptions) in place of step 3.
Before linking Google, the three tools that read your channel return `3201`.
A linked channel with no subscriptions returns a successful page with an empty `subscriptions` array.

## Start the server from the client (stdio)

With stdio, the MCP client starts the server as a child process and communicates over standard input and output.
In the client's local MCP server settings, enter the command for your environment and pass each argument separately.

| Server environment | Command   | Arguments in order                                                    |
| ------------------ | --------- | --------------------------------------------------------------------- |
| Windows            | `cmd.exe` | `/d`, `/c`, `npx.cmd`, `-y`, `@bird-at-nemo/youtube-mcp-server@1.9.0` |
| WSL2 (Ubuntu)      | `npx`     | `-y`, `@bird-at-nemo/youtube-mcp-server@1.9.0`                        |

On Windows, `/d` skips Command Prompt's AutoRun commands and `/c` runs `npx.cmd` and exits.
Set `YOUTUBE_API_KEY` in the client's environment variables for the server, then connect.
Both stdio and Streamable HTTP list all 26 tools in v1.9.0 before you link a Google account.

Neither [listing subtitles](./tools.md#list-video-subtitles) nor [reading transcripts](./tools.md#get-video-transcript)
requires a linked account. On the first transcript call, the server uses `YOUTUBE_API_KEY` to check the default audio
language only if you omit `languages` and the chosen type has candidates with at least two distinct known tags.
Listing subtitles and reading later pages skip this lookup.

Both HTTP session modes expose the same tools. Login determines which calls the server can complete.

If your client still starts an older version, change the package argument to `@bird-at-nemo/youtube-mcp-server@1.9.0`
and restart the server from the client. You can use [search-youtube](./tools.md#search-youtube)
and [get-channel-info](./tools.md#get-channel-info) without running `auth login`.

Call `get-video-info` with the following input.
If the returned array contains the public video's title in the first item's `result.title`,
you have confirmed both server startup and access to the YouTube API.

```json
{ "videos": [{ "video": "dQw4w9WgXcQ" }] }
```

## Start the server in a terminal and connect by URL (Streamable HTTP)

With HTTP, you start the server first, then register its URL in the MCP client.
Set `YOUTUBE_API_KEY` in the terminal that starts the server.
Replace `replace_with_your_api_key` with your key in the commands below.

On Windows, run the following in PowerShell.

```powershell
$env:YOUTUBE_API_KEY = 'replace_with_your_api_key'
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.9.0' --transport http
```

In WSL2, run the following in Bash.

```bash
export YOUTUBE_API_KEY='replace_with_your_api_key'
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' --transport http
```

The `--transport http` option selects HTTP.
When `server.started` appears on standard error, leave the terminal open.
In an MCP client in the same environment, select Streamable HTTP and enter `http://127.0.0.1:3000/mcp`.
Once connected, you can call tools with the same arguments as over stdio.
To stop the server, press `Ctrl+C` in the terminal that started it.
To upgrade, stop the old server, run the command above for your environment, and reconnect the client.

### Reconnect and cancel over HTTP

Both tested MCP protocol versions use the same URL. With `2025-11-25`, the client must keep the `Mcp-Session-Id`
returned at initialization and send it on subsequent requests, including cancellation. If the session has expired or the
server has restarted, reconnect to initialize a new session. With `2026-07-28`, the client cancels an HTTP request by
closing its response stream.

After cancellation or disconnection, the server stops sending further additions or removals. A write already sent
may have taken effect even if the client received no result. Reconnect with the same channel and check the original
playlist ID. For an interrupted removal, search the playlist again and compare the remaining `playlistItemId` values
with those you selected. Resume with only the entries still present. For a move, check the current position of the
exact `playlistItemId` before deciding whether to retry. See the [error guide](./errors.md).

### Change the port or allowed hosts and origins

| Server environment variable | Default                     | Purpose                                                                             |
| --------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| `HTTP_PORT`                 | `3000`                      | Listening port from `1` to `65535`. Update the client URL when you change the port. |
| `HTTP_ALLOWED_HOSTS`        | `localhost,127.0.0.1,[::1]` | Host names accepted in the HTTP `Host` header.                                      |
| `HTTP_ALLOWED_ORIGINS`      | `localhost,127.0.0.1,[::1]` | Host names accepted in the HTTP `Origin` header when the request includes it.       |

Setting an allowlist replaces its default entries.
Enter comma-separated host names without schemes, ports, or wildcards.
For example, with `HTTP_PORT=3100`, the client connects to `http://127.0.0.1:3100/mcp`.
A path other than `/mcp` returns `404`. A `Host` or `Origin` outside its allowlist returns `403`.

The server listens on `127.0.0.1` regardless of the allowlist settings.
If you connect an external client, authenticate the user before the request reaches the server.
Google consent authorizes the server to access YouTube on behalf of the selected channel.

## Authorize Google access for the first time

1. In Google Cloud, enable YouTube Data API v3 and create an OAuth client for a desktop app.
   Download its configuration JSON file and store it where only you can read it.
2. Open a separate terminal as the same OS user that runs the MCP server.
   Prepare the credential store for your environment as described below.
3. Run the initial login command in that terminal, passing the path to the JSON file with `--client-file`.
   The authentication command itself can run without `YOUTUBE_API_KEY`.

| Environment   | Credential storage and setup                                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows       | The server uses Windows PowerShell and the per-user Data Protection API (DPAPI) to store the authorization record under `LOCALAPPDATA`.                                                   |
| WSL2 (Ubuntu) | Set up and unlock a default Secret Service collection in the user's D-Bus session. The server requires `/usr/bin/busctl`, `/usr/bin/flock`, and the `dbus` module for `/usr/bin/python3`. |

In Windows PowerShell, supply the path to the saved JSON file.

```powershell
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file 'C:\path\to\desktop-client.json'
```

In WSL2 Bash, supply a path readable from WSL2.

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file '/path/to/desktop-client.json'
```

Open the URL printed in the terminal in a browser on the same PC.
Select the YouTube channel you want to register and grant YouTube read and write access (`youtube.force-ssl`).
You can use a Windows browser when starting login from WSL2.
The browser returns the result to the command. When registration succeeds, the terminal displays the channel ID.
The first channel you register becomes active.
From your connected MCP client, call `list-my-playlists` with `{}` to see the playlists that channel owns.

## Use an existing channel registration

If you use the same OS account and credential store, v1.9.0 can reuse an existing valid `youtube.force-ssl` grant
to read and write comments and manage playlists.
If your channel has only the v1.0.0 read-only grant, follow these steps to read or write comments or change a playlist.

1. Keep the existing channel registration. While its read-only grant is valid, you can still read your active
   channel’s details, subscriptions, playlists, liked videos, and private playlist items.
   With only that grant, reading comments returns `3236`.
   Writing a comment or changing a playlist returns `3233`. The server checks the grant before contacting YouTube.
2. Run `npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login` in the server environment.
   In Windows PowerShell, use `npx.cmd` in place of `npx`.
   The command reuses your saved desktop client configuration. Select the **same YouTube channel** in the browser,
   approve read and write access, and check the channel ID printed by the command.
3. The running server can use the new grant on the next comment read, comment write, or playlist write.
   The same grant also works after a restart.
   If you interrupt consent or the command cannot verify write access, your previous registration stays in place.
   You can continue reading playlists while the old grant is valid.

## Add a channel, switch channels, or disconnect all channels

In the server environment, append the arguments for your task to `npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0'`.
For example, run `npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth use` to switch the active channel.
Use `npx.cmd` in Windows PowerShell.

| Task                                        | Arguments     | What happens                                                                                                                                                               |
| ------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add or reauthorize a channel                | `auth login`  | The command uses the saved client configuration for consent. When you add another channel, the previously active channel stays active.                                     |
| Switch the active channel                   | `auth use`    | Check the names and IDs and enter the number for your chosen channel. `[active]` marks the current selection. The next channel-authorized request uses your new selection. |
| Disconnect all channels in this environment | `auth logout` | The server stops using all registered channels. It removes each channel's authorization from the credential store as Google confirms revocation.                           |

After switching, call `list-my-playlists` with `{}` to start at the new channel's first page, even on a running server.
You can still use `search-youtube` after switching or disconnecting channels.
If the previous search returned a string in `nextCursor`, pass that value in `cursor` with no other arguments
to get the next page.
After disconnecting all channels, you can still list any channel's public playlists with `list-channel-playlists`.
You can still list subtitles and read transcripts. The API key gives access to public video information and
the items in public or known unlisted playlists that YouTube makes available to the key.
A playlist you started reading with the API key can continue with the same cursor
after a channel switch. For a playlist you started with Google authorization, keep the same channel selected.
For comment threads and replies, keep the same viewing channel, including when reading another channel's comments.
After switching viewers, start each comment listing again with its first-page arguments.
To reconnect in the same environment, run `auth login` without `--client-file`. The client configuration is still saved.

### Confirm the posting channel

1. Call [list-connected-channels](./tools.md#list-connected-channels) and find the row matching `activeChannelId`.
   Use IDs to distinguish identical or missing names. If the list is empty, link the channel you want to post as.
2. To switch, run `auth use` as the server's OS user in the same environment, then list the channels again.
   The MCP tools cannot switch the selection.
3. Get the user's approval for the destination, channel and exact action. Pass the confirmed ID in
   `expectedActiveChannelId`. A mismatch on receipt (`3237`) or a switch during the operation (`3210`) stops
   the write. Confirm the channel again with the user before sending another request.

An existing valid `youtube.force-ssl` grant works. Insufficient access returns `3236` for comment reads and
`3233` for writes. Google consent and [approval of each action](./tools.md#before-writing-a-comment) are separate.

## Restore access to playlists and comments

| Symptom                                                                              | What to do                                                                                                                                                 |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `3203` after restarting WSL2                                                         | Unlock the credential store for the OS user that runs the server and retry the list request on the same MCP connection.                                    |
| `3201` indicating that Google authorization is required                              | Check which OS and user started the server, then run the login command shown in the error message in that environment.                                     |
| `3236` for comment reads or `3233` for a comment or playlist write                   | Run `auth login` as the server's OS user, select the same YouTube channel, and grant `youtube.force-ssl`.                                                  |
| `2008` for a playlist cursor or `2010` for a comment cursor after switching channels | For a list read, check the active channel and start at its first page. Do the same if the channel changes during a list read and you receive `3210`.       |
| You interrupted logout or could not confirm revocation                               | Run `auth logout` again in the same environment to finish disconnecting the remaining channels.                                                            |
| `3202` after disconnecting in another environment                                    | Revocation can also affect other environments using the same Google account and Cloud project. Run `auth login` in the environment you want to keep using. |

If the channel changes during `add-videos-to-playlist`, videos already sent may have been added.
Check the returned item statuses and the original destination playlist before deciding which videos still need adding.
Repeating the entire batch can add a video twice.

For other codes and recovery steps, see the [error guide](./errors.md).

## Tested environments

On December 7, 2026, Windows and WSL2 stdio servers running the v1.3.0 development build both listed 14 tools.
The Windows server used an existing Google grant to read comment threads and replies and move a selected duplicate
entry in a private playlist. The WSL2 credential store was locked (`3203`), so the live comment reads used Windows.
MCP Inspector CLI returned the full comment text for pages of 20 and 100, including multiline text on the larger page.
The display limit of interactive clients was not measured.

On December 4, 2026, the v1.2.0 development build used existing read and write grants on Windows and WSL2.
The Windows stdio client removed a selected occurrence of a repeated video and deleted just one of
two same-name playlists. YouTube returned HTTP 204 for deletion. A separate read confirmed the other playlist and its
videos remained. Public channel listing with the API key returned only public playlists.
On December 5, 2026, a Windows stdio client using a separate read-only grant could list the owner's playlists. Editing
or deleting a playlist and removing an entry each returned `3233` and sent zero writes to YouTube.

On December 1, 2026, the v1.1.0 development build was tested from Codex on Windows with WSL2 stopped and on WSL2
Ubuntu, using both stdio and Streamable HTTP. All four connections listed seven tools, retrieved two pages of a public
playlist before Google login, and saved two liked videos to a newly created private playlist after authorization.
In a separate test on Windows with WSL2 running, a v1.0.0 read-only grant was upgraded for the same channel. Write access was verified with the
development server running and again after a restart. On WSL2 the test used a fresh login.

For the public playlist test, WSL2 used the default Node.js settings. On the tested Windows network, the default
connection returned `3009` and the same API key worked with IPv4.
To try IPv4 first, set `NODE_OPTIONS` to `--dns-result-order=ipv4first` in the server environment.
