# youtube-mcp-server

English · [日本語][readme-ja]

[readme-ja]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/README.ja.md

This Model Context Protocol (MCP) server lets an AI client search YouTube for public videos, channels, and playlists.
It can also read video details, timestamped captions, and playlists. For example, ask your client to pick two videos
from your study playlist and find where each one discusses water temperature. The client can use the video IDs from
the playlist to look up details and quote existing captions with timestamps.

## Features

Version 1.9.0 adds `list-video-subtitles`, bringing the total to 26 tools.
Use it to [check subtitle languages, types, and availability][subtitle-list] without downloading the text.
With [`get-video-transcript`][transcript], you can now pass `languages` in order of preference and use
`subtitleType` to choose uploader-provided or automatically generated subtitles.
For example, if a video offers both, you can request automatic English captions and Japanese uploader subtitles
separately to compare the same passage. Both tools work without linking a Google account.

You can also ask your client to find channels that publish walking tours of Kyoto and check which ones
you already subscribe to. The client collects each channel's `id` from [`search-youtube`][public-search].
It can pass those IDs in the `channels` array of [`get-channel-info`][channel-info] to compare public details
before you link a Google account.

Once linked, use `get-my-channel-info` for your active channel and `list-my-subscriptions` to browse its subscriptions.
Pass the same IDs in `channels` to [`check-my-subscriptions`][subscription-checks] to check the search results
without fetching the subscription list.

Rows with "―" for the tool and version are features that are not built yet (see [Support](#support)).

| Task                                                                                 | Tool                          | Google access                                                   | Since                                                           |
| ------------------------------------------------------------------------------------ | ----------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| Search for public videos, channels, and playlists                                    | `search-youtube`              | No login                                                        | v1.6.0                                                          |
| Look up a public video's title, description, or duration                             | `get-video-info`              | No login                                                        | v1.0.0                                                          |
| List subtitle languages, types, and availability                                     | `list-video-subtitles`        | No login                                                        | v1.9.0                                                          |
| Read timestamped captions by language and type                                       | `get-video-transcript`        | No login                                                        | v1.0.0. Language and type preferences since v1.9.0              |
| Ask Gemini about what a public video shows or sounds like                            | `analyze-video`               | No login. Requires a Gemini API key                             | v1.4.0                                                          |
| Read published top-level comments on a video or channel                              | `list-comment-threads`        | `youtube.force-ssl` for the viewing channel                     | v1.3.0                                                          |
| Read published replies to a parent comment                                           | `list-comment-replies`        | `youtube.force-ssl` for the viewing channel                     | v1.3.0                                                          |
| Compare public details for specific channels                                         | `get-channel-info`            | No login                                                        | v1.8.0                                                          |
| Inspect your active channel                                                          | `get-my-channel-info`         | Read                                                            | v1.8.0                                                          |
| List your active channel's subscriptions                                             | `list-my-subscriptions`       | Read                                                            | v1.8.0                                                          |
| Check whether your active channel subscribes to specific channels                    | `check-my-subscriptions`      | Read                                                            | v1.8.0                                                          |
| Check linked channels and the active posting identity                                | `list-connected-channels`     | Empty list before linking                                       | v1.7.0                                                          |
| Post a top-level comment on a video                                                  | `post-comment`                | `youtube.force-ssl` for the posting channel                     | v1.7.0                                                          |
| Reply to a top-level comment                                                         | `reply-to-comment`            | `youtube.force-ssl` for the posting channel                     | v1.7.0                                                          |
| Edit your own comment or reply                                                       | `update-comment`              | `youtube.force-ssl` for the posting channel                     | v1.7.0                                                          |
| Delete your own comment or reply                                                     | `delete-comment`              | `youtube.force-ssl` for the posting channel                     | v1.7.0                                                          |
| Find a channel's public playlists                                                    | `list-channel-playlists`      | No login                                                        | v1.2.0                                                          |
| Find playlists your channel owns, including private playlists                        | `list-my-playlists`           | Read                                                            | v1.0.0                                                          |
| Read playlist entries in order or find every occurrence of a video                   | `list-playlist-items`         | No login with API-key access, read access for private playlists | v1.0.0. Reading without login since v1.1.0, search since v1.2.0 |
| List your Liked videos                                                               | `list-my-liked-videos`        | Read                                                            | v1.1.0                                                          |
| Create a playlist on your channel                                                    | `create-playlist`             | Write                                                           | v1.1.0                                                          |
| Add videos to your playlist or Liked videos                                          | `add-videos-to-playlist`      | Write                                                           | v1.1.0                                                          |
| Move a selected entry within a manually ordered playlist you own                     | `move-playlist-item`          | `youtube.force-ssl` for the owning channel                      | v1.3.0                                                          |
| Remove selected entries from a playlist you created                                  | `remove-videos-from-playlist` | Write                                                           | v1.2.0                                                          |
| Edit a playlist's original text, translations, or visibility                         | `update-playlist`             | Write                                                           | v1.2.0                                                          |
| Delete a playlist you created                                                        | `delete-playlist`             | Write                                                           | v1.2.0                                                          |
| Upload a local video to your YouTube channel                                         | ―                             | ―                                                               | ―                                                               |
| List public playlists from other creators that you’ve saved to your YouTube library  | ―                             | ―                                                               | ―                                                               |
| Save other creators’ public playlists to your YouTube library or remove them from it | ―                             | ―                                                               | ―                                                               |
| Connect your Google account to the server in fewer steps                             | ―                             | ―                                                               | ―                                                               |

To read or write comments (including on public videos) or move a playlist entry, grant YouTube read and write access
(`youtube.force-ssl`) for the selected channel.

- **Read a discussion.** Call `list-comment-threads` with a video URL in `video`, or a channel in `channel`.
  Pass a returned `parentCommentId` to `list-comment-replies`. To continue either list, call the same tool with
  only its own `nextCursor` value in `cursor`. A null `nextCursor` marks the last page.
- **Reply as the intended channel.** Check the active channel with [`list-connected-channels`][comment-actions].
  Take `videoId`, `threadId`, and `parentCommentId` from the same row returned by `list-comment-threads`.
  Get explicit approval for the video, parent comment, posting channel, and exact reply before using `reply-to-comment`.
  To change channels, run `auth use` in the server terminal and list the channels again.
  Avoid duplicate posts. Do not automatically retry a held reply or an `unconfirmed` write.
- **Move one occurrence of a video.** In a manually ordered playlist your channel owns, find the entries for that video
  with `list-playlist-items` using `playlist` and `match`. Pass the chosen row's `playlistItemId`, the same `playlist`,
  and the destination `playlistPosition` (counting from 1) to `move-playlist-item`. If it returns `unconfirmed`,
  read the playlist again and check the position of that same entry before deciding whether to retry.

For input and output examples, see [parent comments][parent-comments], [replies][comment-replies],
and [playlist item moves][playlist-item-moves]. For setup and troubleshooting, see [Google access][github-connections]
and [error recovery][github-errors].

### Support

If you find YouTube MCP Server useful, you can [support its development on Ko-fi](https://ko-fi.com/birdatnemo).
With enough support, I'd like to explore the features marked "―" in the table.

## Connect an MCP client with npx

### 1. Create a YouTube API key

Install Node.js 24.x or 26 and later, and npm, in the environment that will run the server.
On Windows, run `node --version` and `npm --version` in a Windows terminal. For WSL2, run them inside WSL2.

Select a Google Cloud project, enable the YouTube Data API v3, and create an API key for that project.
The server requires this key at startup. With this key alone, you can search for public videos, channels, and
playlists and read public channel details, video information, and captions without connecting a Google account.
[Google's YouTube Data API setup guide][youtube-api]

### 2. Register the server with your MCP client

In the client's local MCP server settings, select `stdio` (standard input and output).
Name the server `youtube`. Use the command for the environment that runs the server, and enter each argument separately.

| Environment   | Command   | Arguments in order                                                    |
| ------------- | --------- | --------------------------------------------------------------------- |
| Windows       | `cmd.exe` | `/d`, `/c`, `npx.cmd`, `-y`, `@bird-at-nemo/youtube-mcp-server@1.9.0` |
| WSL2 (Ubuntu) | `npx`     | `-y`, `@bird-at-nemo/youtube-mcp-server@1.9.0`                        |

Set `YOUTUBE_API_KEY` to your API key in the client's environment settings for this server.
If your client accepts an `mcpServers` configuration file, replace `replace_with_your_api_key` in this WSL2 example.
On Windows, also replace `command` and `args` with the values in the Windows row above.

```json
{
  "mcpServers": {
    "youtube": {
      "command": "npx",
      "args": ["-y", "@bird-at-nemo/youtube-mcp-server@1.9.0"],
      "env": { "YOUTUBE_API_KEY": "replace_with_your_api_key" }
    }
  }
}
```

On first use, `npx` downloads and runs the specified package version. The `-y` option skips the download prompt.
On Windows, `/d` disables Command Prompt's AutoRun commands and `/c` runs `npx.cmd` and exits.
Save the settings and connect. The v1.9.0 server lists all 26 tools before you connect a Google account.
If you see `1001` at startup, check the client's `YOUTUBE_API_KEY` setting for this server.

### 3. Look up a public video title

Ask your client, “Use the YouTube tool to find the title of `https://youtu.be/dQw4w9WgXcQ`.”
If the client lets you call tools directly, call `get-video-info` with the JSON below.
Use an array for `videos` even when looking up a single video.

```json
{ "videos": [{ "video": "dQw4w9WgXcQ" }] }
```

On success, `result.title` in the first array element contains the title.
In the raw MCP response, parsing `content[0].text` as JSON gives you that same array.

To see which subtitles are available, call `list-video-subtitles` with `{ "video": "dQw4w9WgXcQ" }`.
You can also pass the same input directly to `get-video-transcript` to read the captions.
On first use, the server downloads `yt-dlp` from GitHub Releases and needs permission to write to its cache and run
the downloaded file. If suitable captions are available, the first page contains their text and timestamps.

## Read your playlists (optional)

To list playlists you own, connect Google from a terminal in the same operating system and user account as the server.
If you run the server in both Windows and WSL2, register your channel in each environment.

1. Configure the OAuth consent screen in Google Cloud. For an external app in testing, add your Google account as a
   test user. Create an OAuth client with the application type **Desktop app**, download its JSON file, and store it
   where only you can read it.
   [Google's consent screen guide][google-consent] · [Desktop app setup][google-desktop]
2. On Windows, the Data Protection API (DPAPI) protects the channel registration for the signed-in user.
   In WSL2, set up and unlock the default Secret Service collection in your user's D-Bus session.
   The server uses `/usr/bin/busctl`, `/usr/bin/flock`, and the `dbus` module for `/usr/bin/python3`.
3. Run the first-time login command for your environment. Replace the path after `--client-file` with the path to your
   downloaded JSON file.

Windows (PowerShell)

```text
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file 'C:\path\to\desktop-client.json'
```

WSL2 (Bash)

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file '/path/to/desktop-client.json'
```

Open the URL from the terminal in a browser on the same computer, select the YouTube channel, and grant YouTube read and write access.
When the terminal shows the channel ID, registration is complete.
In the same MCP connection, call `list-my-playlists` with `{}`. The `playlists` array lists the active channel's
playlists and is empty if the channel owns none.
Pass a returned `playlistId` as the `playlist` argument to `list-playlist-items` to read its videos in order.

## Analyze video frames and audio (optional)

`analyze-video` sends a range of a public video and your question to Gemini, and returns the answer with timestamped
scenes that support it. Use it for questions that need the picture, such as a diagram shown in a lecture or the steps
in a screen demo. For questions that the speech or the video details can answer, use `get-video-transcript` or
`get-video-info`, which cost nothing on Gemini.

To use it, create a Gemini API key in Google AI Studio and set it in the server's environment, like the YouTube API
key.

| Environment variable         | When to set it         | Meaning                                                                                                                     |
| ---------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `YOUTUBE_MCP_GEMINI_API_KEY` | To use `analyze-video` | Gemini API key. Without it, the server still starts and only `analyze-video` returns error `3401`.                          |
| `YOUTUBE_MCP_GEMINI_MODEL`   | Optional               | Model to use. Defaults to `gemini-4-hydrogen`. To favor cost or response time, set a model such as `gemini-3.5-flash-lite`. |

One call analyzes a limited length: 900 seconds with the default settings. For a longer video, pass the returned
`analyzedRange.endSeconds` as the next `startSeconds` to continue. For input and output examples, see the
[tool reference](docs/guides/tools.md#analyze-video). For failures, see [error recovery](docs/guides/errors.md).

### Cost and limits

- Gemini bills the account of the user who created the key.
- Content sent with a free-tier key, such as the video URL and range and the question, is used to improve Google's
  products. Content sent with a paid-tier key is not, according to the [Gemini API pricing page][gemini-pricing] as
  checked on December 8, 2026.
- A call can still be charged after it times out (`3407`) or is canceled.
- Analyzing 900 seconds with the default settings used about 95,000 input tokens in measurements on December 11, 2026.
  At the price on the check date ($1.50 per million input tokens for `gemini-4-hydrogen`), the input alone costs about
  $0.14 per call. The answer is charged as output too, and the input price of `gemini-3.5-flash-lite` is one fifth of
  that of `gemini-4-hydrogen`.
- Continuing a long video without pausing between calls can reach the per-minute request limit and return `3404`.
  Wait about a minute and call again. On the free tier, `gemini-4-hydrogen` was also limited to 20 requests a day
  (December 11, 2026).

[gemini-pricing]: https://ai.google.dev/gemini-api/docs/pricing

## User guides

These links open the v1.9.0 release guides.

- [Tool reference][github-tools] — examples for all 26 tools, including how to select subtitles, compare channels,
  check subscriptions, reply to comments, and move one occurrence of a video within a playlist.
- [Error codes and recovery][github-errors] — partial results and what to check before retrying.
- [Windows and WSL2 connections][github-connections] — how to connect a client and select a channel with
  the read or write access you need.

See earlier guides for [v1.8.0][guides-v1-8], [v1.7.0][guides-v1-7], [v1.6.0][guides-v1-6], [v1.4.0][guides-v1-4],
[v1.3.0][guides-v1-3], [v1.2.0][guides-v1-2], [v1.1.0][guides-v1-1], and [v1.0.0][guides-v1-0].
The [documentation on GitHub Pages][pages] follows the `main` branch.

The npm package includes this README and all three guides in English and Japanese.
To read the bundled guides locally, run the following commands in an empty directory.
In Windows PowerShell, use `npm.cmd` for the first command.

```bash
npm pack '@bird-at-nemo/youtube-mcp-server@1.9.0'
tar -xf bird-at-nemo-youtube-mcp-server-1.9.0.tgz
```

`npm pack` downloads the specified package version. For `tar`, `-x` extracts the archive and `-f` specifies its file.
Open `package/README.md` in a Markdown viewer to read the bundled [tool reference](docs/guides/tools.md),
[error guide](docs/guides/errors.md), or [connection guide](docs/guides/connections.md) offline.
The [bundled Japanese README](./README.ja.md) links to the guides in `package/docs/guides/ja/`.

### Run the server over Streamable HTTP

Set `YOUTUBE_API_KEY` in a terminal and start the server using the command below.
In Windows PowerShell, replace `npx` with `npx.cmd`.

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' --transport http
```

The `--transport http` option selects Streamable HTTP.
Set your client's Streamable HTTP endpoint to `http://127.0.0.1:3000/mcp`.
To change the port or allowed hosts and origins, see the [connection guide][http-settings].

HTTP request bodies are limited to 4 MiB and headers to 16 KiB.
The server allows 60 seconds to receive headers, 300 seconds to receive the whole request,
and 5 seconds of idle time on a connection after a response.

[subtitle-list]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#list-video-subtitles
[transcript]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#get-video-transcript
[channel-info]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#get-channel-info
[subscription-checks]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#check-my-subscriptions
[comment-actions]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#list-connected-channels
[public-search]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#search-youtube
[parent-comments]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#list-comment-threads
[comment-replies]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#list-comment-replies
[playlist-item-moves]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md#move-playlist-item
[github-tools]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/tools.md
[github-errors]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/errors.md
[github-connections]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/connections.md
[guides-v1-8]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.8.0/docs/guides
[guides-v1-7]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.7.0/docs/guides
[guides-v1-6]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.6.0/docs/guides
[guides-v1-4]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.4.0/docs/guides
[guides-v1-3]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.3.0/docs/guides
[guides-v1-2]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.2.0/docs/guides
[guides-v1-0]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.0.0/docs/guides
[pages]: https://mkoichiro.github.io/youtube-mcp-server/
[guides-v1-1]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.1.0/docs/guides
[youtube-api]: https://developers.google.com/youtube/data/getting-started
[google-consent]: https://developers.google.com/workspace/guides/configure-oauth-consent
[google-desktop]: https://developers.google.com/identity/protocols/oauth2/native-app
[http-settings]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/connections.md#change-the-port-or-allowed-hosts-and-origins

## Use the playlist tools

In v1.9.0, `auth login` requests YouTube read and write access (`youtube.force-ssl`).
An existing v1.0.0 read-only grant can still list playlists and their items while the grant is valid.
If your channel already has a valid `youtube.force-ssl` grant, you can reuse it to read and write comments
and move playlist entries.
To add write access, run `npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login` (`npx.cmd` in PowerShell),
select the same channel, and approve the request.

To read a public playlist, call `list-playlist-items` with its ID or URL in `playlist`.
The server uses the API key first. If YouTube reports that access to the playlist items was denied or the playlist
was not found, the server tries the same page once with the selected Google channel. If a connection is required,
follow the login command in error `3201`. API key errors and quota limits return directly.
To continue, pass only the previous `nextCursor` in `cursor`. Each page uses the same authentication method as the
first successful page. For a channel-authorized read, keep the same channel selected.

Since v1.2.0, each `list-playlist-items` row has included `playlistItemId` and `playlistPosition`.
The ID identifies one occurrence of a video, and the position counts from 1 in the full playlist.
On a regular page, each field is `null` if YouTube omits its value. Rows in `list-my-liked-videos` contain `videoId` and `title`.

To find every occurrence of specific videos in one call, pass `playlist` and `match` to `list-playlist-items`.
Use your playlist ID or URL and 1 to 10 video IDs or URLs. Omit `pageSize` and `cursor`.

```json
{ "playlist": "PLstudy", "match": ["AAAAAAAAAAA", "https://youtu.be/BBBBBBBBBBB"] }
```

The response lists each matching entry in playlist order, including repeated occurrences of the same video.
Each match has a `playlistItemId`, a `playlistPosition`, and a `videoId`. The `title` can be `null`.
A successful search always returns `nextCursor: null` and an `inputErrors` array.
Each invalid video reference appears there with its original `input` and an `error` containing `code` and `message`.
If all references are valid, `inputErrors` is empty even when no entries match.

For example, if the same video has two matches and you want to remove the second one, copy that row's
`playlistItemId` into `playlistItemIds` in a call to `remove-videos-from-playlist`.
Use the actual ID from the search result in place of `second-entry-id`.

```json
{ "playlist": "PLstudy", "playlistItemIds": ["second-entry-id"] }
```

On success, the other entry and the YouTube video remain available.
If the operation stops partway through, check `items` and `stopReason`, then search the playlist again
to see which entries remain.

Use `list-channel-playlists` with a channel ID, @handle, or channel URL to list public playlists with the server API key.
With write access, you can manage playlists created by the selected channel.
Use `remove-videos-from-playlist` to remove entries by `playlistItemId`. Use `update-playlist` to edit original text,
translations, or visibility. To delete the entire playlist, use `delete-playlist`.

With `update-playlist`, omit `targetLanguage` to edit the original title or description.
For example, `{"playlist":"PLstudy","targetLanguage":"ja","description":""}` clears only the existing Japanese
translation's description. To add a translation, supply its title. If the original language is unset, also supply
`originalLanguage`. To make an existing translation the original, set `playlist` to the list ID and `originalLanguage`
to that translation's language tag. The previous original text is kept as a translation.

After connecting your channel, you can save two of your liked videos to a new playlist.

1. Call `list-my-liked-videos` with `{}`. Choose two entries from `items` that have a `videoId`.
2. Call `create-playlist` with a `title`. The new playlist is private by default. On success, it returns a `playlistId`
   and a `playlistUrl`.
3. Call `add-videos-to-playlist` with that `playlistId` in `playlist` and the two video IDs in the `videos` array.
   You can pass 1 to 10 videos per call. Check `items` for each video's result and `stopReason` if the operation stopped.

## Development

From the repository root, run `npm ci` to install the locked dependencies and `npm run build` to compile the server.
You can then run `node dist/src/index.js` from the root with the same server or authentication arguments shown above.
`npm run check` runs the full set of checks, including type checking, tests, and documentation generation.
`npm run docs:build` generates HTML for the user guides, developer guides, and internal API in `docs/api/`.
Open `docs/api/index.html` to browse it.

The table links to the v1.9.0 developer guides.
The [v1.0.0 developer guides][dev-guides-v1-0] are available in Japanese.

| Document                                      | Contents                                                         |
| --------------------------------------------- | ---------------------------------------------------------------- |
| [Development workflow][workflow]              | Tests, development commands, code conventions, and commit checks |
| [Architecture and internal API][architecture] | Module responsibilities and APIs for errors and logging          |
| [Testing][testing]                            | Test case definitions, ID checks, and the generated inventory    |
| [Dependencies][dependencies]                  | Direct dependencies, their roles, and checks when updating them  |
| [Logging][logging]                            | Events, fields, redaction, and shutdown behavior                 |

[workflow]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/development/workflow.md
[architecture]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/development/architecture.md
[testing]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/development/testing.md
[dependencies]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/development/dependencies.md
[logging]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/development/logging.md
[dev-guides-v1-0]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.0.0/docs

## License

The server is distributed under the [MIT License](https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/LICENSE).

### yt-dlp for captions

The server downloads the official `yt-dlp` executable (version `2026.10.26`) from GitHub Releases when needed for
captions. It is distributed separately from the npm package.
The `yt-dlp` source code uses the Unlicense. The official executable includes third-party code and is
licensed as a whole under GPL-3.0-or-later.
See the [upstream licensing notes][yt-dlp-license] and the [list of third-party licenses][yt-dlp-third-party-licenses].

[yt-dlp-license]: https://github.com/yt-dlp/yt-dlp/blob/2026.10.26/README.md#licensing
[yt-dlp-third-party-licenses]: https://github.com/yt-dlp/yt-dlp/blob/2026.10.26/THIRD_PARTY_LICENSES.txt
