# YouTube MCP Server tool reference

[日本語](./ja/tools.md) · [Setup](../../README.md)

The v1.1.0 development build exposes seven tools over stdio and Streamable HTTP.
The server needs a YouTube Data API key (`YOUTUBE_API_KEY`). All seven tools appear before you connect a Google account.
A channel connected with v1.0.0 can still read its playlists. To write, grant access for that same channel.
See [Google connection instructions](./connections.md).

| Task                                                                 | Tool                     | Google access                                                                                           |
| -------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------- |
| Get the title, description, or duration of a public video            | `get-video-info`         | None                                                                                                    |
| Read existing subtitles with timestamps                              | `get-video-transcript`   | None                                                                                                    |
| Find playlists owned by your channel, including private playlists    | `list-my-playlists`      | Read                                                                                                    |
| Read a regular playlist by ID or URL                                 | `list-playlist-items`    | None for playlists accessible with the API key. Read access for private playlists the channel can view. |
| Read Liked videos for your channel                                   | `list-my-liked-videos`   | Read                                                                                                    |
| Create an empty playlist for your channel                            | `create-playlist`        | Write                                                                                                   |
| Add videos to one of your channel's playlists or to its Liked videos | `add-videos-to-playlist` | Write                                                                                                   |

For example, a user might ask which video in their study playlist explains how to brew tea, and when.
The client can answer in four steps.

1. Find the study playlist with `list-my-playlists` and take its `playlistId`.
2. Pass that ID to `list-playlist-items` to get the video IDs.
3. Call `get-video-info` with those IDs and use the titles and descriptions to choose a video.
4. If the video has subtitles, use `get-video-transcript` to find the relevant passage and its timestamp.

To save two Liked videos, get their video IDs from `list-my-liked-videos`, then give `create-playlist` a title.
Pass the returned playlist ID and the two video IDs to `add-videos-to-playlist`.
Check that both items are `added` and open the returned `playlistUrl` to see the result.

## How to read the examples

Each input is the argument object to pass to the tool over either stdio or Streamable HTTP.
The IDs, metadata, subtitles, and cursors are illustrative. The example videos have Japanese titles.

When a tool returns data, read `structuredContent` or parse the JSON in `content[0].text`.
For `get-video-info`, the shape of `structuredContent` depends on the negotiated MCP version.
`isError` reports the outcome of the whole call. A stopped write can return a result body with `isError: true`.
If the server cannot return a result body, `content[0].text` contains an explanation and an error number in brackets.
If the MCP SDK rejects the arguments during validation, it does not assign a server error number.
See [Error codes](./errors.md).

## get-video-info

Pass an array of 1–50 entries in `videos`. Each entry's `video` is a video ID or URL string.
Use an array even for a single video. Repeated entries each count toward the limit.

```json
{ "videos": [{ "video": "abcdefghijk" }] }
```

The response preserves the order, length, and duplicates of the input array.
Each entry contains the original `input` string, a `result` field for the video details, and an `error` field.

```json
[
  {
    "input": "abcdefghijk",
    "result": {
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方",
      "channelId": null,
      "channelTitle": null,
      "publishedAt": null,
      "durationSeconds": 90,
      "thumbnails": [],
      "normalizedVideoUrl": "https://www.youtube.com/watch?v=abcdefghijk",
      "statistics": { "viewCount": "100", "likeCount": null, "commentCount": null },
      "hasManualCaptions": true,
      "defaultLanguage": "ja",
      "defaultAudioLanguage": "ja",
      "liveStatus": "none",
      "liveStreamingDetails": {
        "scheduledStartTime": null,
        "actualStartTime": null,
        "actualEndTime": null
      },
      "description": "お湯の温度を説明します．",
      "descriptionTruncated": false,
      "retrievedAt": "2026-11-27T00:00:00.000Z"
    },
    "error": null
  }
]
```

With MCP `2026-07-28`, `structuredContent` is the array shown above.
With MCP `2025-11-25`, `structuredContent.result` contains the array.
With either version, parsing `content[0].text` as JSON returns the array.

| Outcome for one entry                                                            | `result`      | `error`                                                 |
| -------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------- |
| The video was retrieved                                                          | Video details | `null`                                                  |
| YouTube returned a successful response but did not include this video            | `null`        | `null`                                                  |
| The input URL or ID was invalid, or the API returned invalid data for this video | `null`        | An object with an integer `code` and a string `message` |

When both fields are `null`, the response does not distinguish a private video from a deleted one or another cause.
Other entries in the same response can still contain usable results.

### Choose which fields to return

Use `globalOptions` for the whole request and `localOptions` inside a `videos` entry for a single video.
For each option, the server uses the local value first, then the global value, then the default.

| Option                | Scope           | Type and behavior                                                                                                                                                               |
| --------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `descriptionMaxChars` | Local or global | Integer, default `500`. A positive value limits the number of grapheme clusters (user-perceived characters). Use `0` to omit the description fields or `-1` for the full text.  |
| `tags`                | Local or global | Boolean, default `false`. Set to `true` to return the uploader's tags as an array of strings, or `[]` if there are none.                                                        |
| `language`            | Global          | A BCP 47 language tag such as `ja`. Requests that language for the title and description. If omitted, or if there is no translation, YouTube returns the default-language text. |

This call requests Japanese titles and descriptions and asks for the full description of this video.

```json
{
  "videos": [{ "video": "abcdefghijk", "localOptions": { "descriptionMaxChars": -1 } }],
  "globalOptions": { "language": "ja" }
}
```

When descriptions are enabled, `description` and `descriptionTruncated` are both present.
An unavailable description yields `null` and `false`. A shortened description yields the shortened text and `true`.
Both keys are omitted when `descriptionMaxChars` is `0`. The `tags` key is present only when tags are requested.

All other keys in the video details are required.

- `videoId` is the normalized ID. `normalizedVideoUrl` is the standard watch URL for that ID.
- Timestamps are ISO 8601 strings in UTC. `retrievedAt` records when the server retrieved the metadata.
  `publishedAt`, `title`, `channelId`, `channelTitle`, and `durationSeconds` (in seconds) can each be `null`.
- `statistics` always has `viewCount`, `likeCount`, and `commentCount`. Each is a string of decimal digits or `null`.
- `thumbnails` is an array of objects with `url`, `width`, and `height`. Dimensions are in pixels and can be `null`.
  An empty array means the response contains no thumbnail candidates.
- `hasManualCaptions` is a boolean or `null`. It describes uploader-provided subtitles.
  The value does not indicate whether automatic subtitles are available.
- `defaultLanguage` is the language of the title and description. `defaultAudioLanguage` is the audio language.
  Either can be `null`.
- `liveStatus` is `none`, `upcoming`, `live`, or `null`.
  `liveStreamingDetails` always has `scheduledStartTime`, `actualStartTime`, and `actualEndTime`.
  Each is a timestamp or `null`.

## get-video-transcript

Read existing subtitles for one public video that can be watched without signing in.
On the first call, pass only the `video` string.
This works with regular videos, Shorts, and processed livestream archives.

```json
{ "video": "abcdefghijk" }
```

This response contains the entire transcript on one page.

```json
{
  "videoId": "abcdefghijk",
  "language": "ja",
  "subtitleType": "manual",
  "segments": [{ "startSeconds": 0.5, "endSeconds": 2, "text": "湯を沸かします．" }],
  "nextCursor": null
}
```

All five top-level keys are present on every page. Here the speaker says “Boil the water” from 0.5 to 2 seconds
after the start of the video. `language` identifies the selected subtitle track and can be `null` if unknown.

The server prefers uploader-provided subtitles (`manual`). If none are eligible, it selects original
auto-generated subtitles (`automatic`). Among tracks of the same type, it prefers an exact match to the default
audio language, followed by a match on the base language. Live chat and automatically translated tracks are excluded.
The tool accepts no language, time range, or page size argument.
It fails if the selected track has no downloadable WebVTT subtitles.

`segments` is an array in subtitle order.
A normal segment has numeric `startSeconds` and `endSeconds` and a string `text`.
If a segment has an error, any readable values are retained, unreadable values are `null`,
and `error.message` explains why.
The entire page serialized as JSON is limited to 50,000 grapheme clusters.
If a long segment is split, every fragment, including the last, keeps the original timestamps and has `partial: true`.

When `nextCursor` is a string, pass it back to the same tool as shown below, replacing `example-cursor` with the value
from the preceding page. Stop when `nextCursor` is `null`.

```json
{ "cursor": "example-cursor" }
```

The cursor refers to a transcript held by the same server process.
It expires 30 minutes after storage or the last successful use. A restart or eviction to enforce the cache limits
(100 transcripts and 64 MiB total) can also invalidate it.
If you receive error `3117`, start again with the original `video`.

## Accepted video URLs

`get-video-info`, `get-video-transcript`, and entries in `add-videos-to-playlist`'s `videos` array accept
an 11-character video ID made up of ASCII letters, digits, `_`, or `-`.
They also accept HTTP and HTTPS URLs in the following forms. Replace `ID` with the video ID.

| Host                                               | Path                                                          |
| -------------------------------------------------- | ------------------------------------------------------------- |
| `youtube.com`, `www.youtube.com`, `m.youtube.com`  | `/watch?v=ID`, `/shorts/ID`, `/live/ID`, `/embed/ID`, `/v/ID` |
| `music.youtube.com`                                | `/watch?v=ID`                                                 |
| `youtu.be`, `www.youtu.be`                         | `/ID`                                                         |
| `youtube-nocookie.com`, `www.youtube-nocookie.com` | `/embed/ID`                                                   |

A start time or `list` parameter on a video URL still identifies a single video for these tools.

## list-my-playlists

List the regular playlists owned by the active Google-connected YouTube channel, including its private playlists.
Pass an empty object for the first page, or set `pageSize` to request a specific page size.

```json
{}
```

Use the `playlistId` in this example to read the videos in the study playlist.

```json
{
  "playlists": [{ "playlistId": "PL-123", "title": "勉強用", "itemCount": 2 }],
  "nextCursor": null
}
```

`playlists` follows YouTube's response order. All three keys are required for every entry.
`playlistId` and `title` are strings. `itemCount` is the total number of items in the playlist, a nonnegative integer.
Each can independently be `null` if unavailable. A count of `0` means empty, while `null` means unknown.
If the channel owns no playlists, `playlists` is `[]`.
Use the ID to distinguish playlists with identical titles. If a row has a null ID, you cannot pass it to the next tool.

## list-playlist-items

Read videos in playlist order. The first page uses the API key. A public playlist or an unlisted playlist
accessible by its ID or URL can be read without connecting Google, even when the credential store is locked.
If YouTube reports that the playlist is inaccessible or cannot be found, the server tries the same page once with
the selected channel's Google authorization. This can retrieve a private playlist the channel can view.
An invalid key, an exhausted quota, or a network failure does not trigger this second attempt.

On December 1, 2026, the v1.1.0 development build read both a public and an unlisted playlist with the key alone.
For the unlisted playlist, an item added moments earlier was visible with Google authorization before it appeared
with the key. Both a private playlist and an ID with no known playlist produced the same initial response.
An error alone cannot tell you which of those cases applies to a particular ID.

The first call requires `playlist`, a string containing the playlist ID or playlist page URL.

```json
{ "playlist": "https://www.youtube.com/playlist?list=PL-123", "pageSize": 1 }
```

Here is the first page.

```json
{
  "playlistId": "PL-123",
  "items": [{ "videoId": "abcdefghijk", "title": "お茶のいれ方" }],
  "nextCursor": "example-cursor"
}
```

The example retrieves the first of two items. `playlistId` is a string on every page.
`items` preserves both playlist order and duplicates. Each entry has both `videoId` and `title`.
Each field is a string or `null`. Even entries with two null fields stay in the array.
An accessible but empty playlist returns `items: []`. A missing or inaccessible playlist fails the call.

A playlist ID can contain ASCII letters, digits, `_`, and `-`. It has no required prefix or fixed length.
For a URL, use `https://www.youtube.com/playlist` with exactly one valid `list` parameter.
Other query parameters and fragments are ignored. A watch URL such as `/watch?v=ID&list=…` is not a playlist page URL.

## list-my-liked-videos

Read Liked videos for the selected channel. Pass `{}` for the default page or set `pageSize` on the first call.

```json
{ "pageSize": 2 }
```

This example page contains two Liked videos.

```json
{
  "playlistId": "LL-example",
  "items": [
    { "videoId": "abcdefghijk", "title": "お茶のいれ方" },
    { "videoId": "01234567890", "title": "お湯の温度" }
  ],
  "nextCursor": null
}
```

Each page has the same fields and rules for order, duplicates, and missing values as `list-playlist-items`.
`nextCursor: null` means you reached the end available through the API. A failure getting a page is an error.
If YouTube supplies no Liked videos playlist ID for the channel, the tool returns error `3234`.

On December 1, 2026, the development build retrieved 13 items in one page for one channel, without missing IDs
or titles. The count and the first and last items matched the channel's YouTube screen. Other channels can differ
in size and in how much of their history the API exposes.

## Read subsequent playlist pages

All three playlist listing tools accept an integer `pageSize` from 1 to 50 on the first call. The default is 50.
A short page can still have a successor. Stop when `nextCursor` is `null`.
For example, pass the exact cursor from `list-playlist-items` back to the same tool.

```json
{ "cursor": "example-cursor" }
```

Send only `cursor`. It retains the method that retrieved the first page. An API-key cursor still works after a channel
switch or a credential store lock. A Google-authorized cursor requires the original channel to be selected with usable
authorization. Use each cursor only with the tool that returned it.

On this final page, YouTube returned a title but no video ID for the second item.

```json
{
  "playlistId": "PL-123",
  "items": [{ "videoId": null, "title": "補足" }],
  "nextCursor": null
}
```

If someone edits a playlist between page requests, items can appear twice or be missed.

## create-playlist

Create an empty playlist for the selected channel. Pass a `title` string with at least one non-whitespace character.
The optional `description` is a string. Omitting it sends no description. The optional `privacyStatus` accepts
`private` (default), `unlisted` (accessible by link), or `public`. None of these arguments accepts `null`.
This example creates a private playlist.

```json
{ "title": "復習用" }
```

The result identifies the newly created playlist.

```json
{
  "status": "created",
  "playlistId": "PL-review",
  "playlistUrl": "https://www.youtube.com/playlist?list=PL-review",
  "error": null
}
```

All four keys are required. On `created`, `isError` is `false` and you can pass the returned ID or URL to
`add-videos-to-playlist`. For the other statuses, `isError` is `true`, both playlist fields are `null`, and
`error` has an integer `code` and a string `message`.

| `status`      | Outcome                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `notExecuted` | The server stopped before sending the request, for example because write access was missing.                                                |
| `failed`      | YouTube rejected creation. Check the error before changing the title or other input.                                                        |
| `unconfirmed` | The request was sent but its outcome or new ID could not be confirmed. Check your channel's playlists before deciding whether to try again. |

Each successful creation makes a new playlist, even when the title already exists. A newly created playlist may take
time to appear in `list-my-playlists`. Keep the returned ID and URL to distinguish it from playlists with the same name.

## add-videos-to-playlist

Pass one destination in `playlist` (a playlist ID or playlist page URL) and 1–10 video ID or URL strings in `videos`.
For a regular playlist, the selected channel must own it. For Liked videos, use the `playlistId` returned by
`list-my-liked-videos`. Adding there can change the video's rating to a like. Watch Later and other channels'
playlists are ineligible, even if you can read them.
If you know only a regular playlist's title, use `list-my-playlists` to identify the intended ID first.

```json
{ "playlist": "PL-review", "videos": ["abcdefghijk", "01234567890"] }
```

The server processes entries in input order. YouTube controls their display order in the playlist.
Duplicates and invalid video strings each count toward the limit. An empty array, more than ten entries, or a
non-string entry fails validation before any addition. An invalid destination returns error `2007` without an item list.
When the destination ID is valid, each structured result includes its ID and URL, an `items` array with one result
per original input in order, and `stopReason`. For example, this result shows a channel change before the second send.

```json
{
  "playlistId": "PL-review",
  "playlistUrl": "https://www.youtube.com/playlist?list=PL-review",
  "items": [
    { "input": "abcdefghijk", "status": "added", "playlistItemId": "item-A", "error": null },
    { "input": "01234567890", "status": "notExecuted", "playlistItemId": null, "error": null }
  ],
  "stopReason": {
    "code": 3210,
    "message": "Channel registrations changed. Wait for other changes to finish and retry the command."
  }
}
```

`input` is the original string. All four keys are present for every item. A public error has `code` and `message`.

| Item `status` | `playlistItemId` | `error`      | Outcome                                                                                                               |
| ------------- | ---------------- | ------------ | --------------------------------------------------------------------------------------------------------------------- |
| `added`       | String           | `null`       | YouTube confirmed the addition. This ID identifies that occurrence in the playlist.                                   |
| `failed`      | `null`           | Public error | The video reference is invalid or YouTube rejected the addition. The server continues if only this video is affected. |
| `unconfirmed` | `null`           | Public error | The outcome after sending is unknown. The server stops before sending later entries.                                  |
| `notExecuted` | `null`           | `null`       | No addition was sent for this entry. See `stopReason` for the reason.                                                 |

If processing finishes with only successful additions or video-specific failures, `stopReason` is `null` and
`isError` is `false`. Check every item, even when the call succeeds. A problem affecting the destination or
authorization, a change of selected channel, or an unconfirmed write stops the request. `isError` is then `true`,
`stopReason` contains the public error, and earlier additions remain in the playlist.

On December 1, 2026, ten additions took about 14 seconds on Windows over each of stdio and Streamable HTTP.
In the same test, adding the same video twice to one regular playlist produced two entries with distinct
`playlistItemId` values. Repeating a call can therefore add duplicates. When an item is `unconfirmed` (`3304`) or the
client cancels or disconnects without receiving a result, open the destination URL and check the actual entries before
deciding which videos still need adding. For an interrupted creation, check `list-my-playlists` and YouTube first.
An existing title or duplicate video alone cannot confirm which request created it.
Cancellation stops further sends once received. A request already sent can still take effect.
The server never sends a write again automatically or resumes the remaining entries after reconnection.
