# YouTube MCP Server tool reference

[日本語](./ja/tools.md) · [Setup](../../README.md)

YouTube MCP Server v1.0.0 provides four read-only tools. The server needs a YouTube Data API key (`YOUTUBE_API_KEY`).
All four tools appear in the client's tool list as soon as the server starts.
To use the playlist tools, connect a YouTube channel through Google and grant read-only access.

| Task                                                              | Tool                   | Google connection required |
| ----------------------------------------------------------------- | ---------------------- | -------------------------- |
| Get the title, description, or duration of a public video         | `get-video-info`       | No                         |
| Read existing subtitles with timestamps                           | `get-video-transcript` | No                         |
| Find playlists owned by your channel, including private playlists | `list-my-playlists`    | Yes                        |
| Read videos from a playlist in playlist order                     | `list-playlist-items`  | Yes                        |

For example, a user might ask which video in their study playlist explains how to brew tea, and when.
The client can answer in four steps.

1. Find the study playlist with `list-my-playlists` and take its `playlistId`.
2. Pass that ID to `list-playlist-items` to get the video IDs.
3. Call `get-video-info` with those IDs and use the titles and descriptions to choose a video.
4. If the video has subtitles, use `get-video-transcript` to find the relevant passage and its timestamp.

## How to read the examples

Each input is the argument object to pass to the tool over either stdio or Streamable HTTP.
The output examples show the data returned on success. The IDs, metadata, subtitles, and cursors are illustrative.
The example video and playlists have Japanese titles, and the video's audio and subtitles are in Japanese.

On success, `isError` is `false`. The result is available in `structuredContent` and as JSON text in `content[0].text`.
For `get-video-info`, the shape of `structuredContent` depends on the negotiated MCP protocol version.
If the server reports a failure for the whole call, `isError` is `true` and `content[0].text` ends with a number
in square brackets. Use that number to look up the recovery steps in [Error codes](./errors.md).
If the MCP SDK rejects the arguments during schema validation, it does not assign a server error number.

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

Both video tools accept an 11-character video ID made up of ASCII letters, digits, `_`, or `-`.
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

List the videos in a regular playlist that the active channel can view, in playlist order.
This includes the channel's own playlists and other people's public or unlisted playlists shared with the channel.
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

### Read subsequent playlist pages

For both playlist tools, the initial `pageSize` is an integer from 1 to 50 and defaults to 50.
A short page can still have a successor. Stop only when `nextCursor` is `null`.
To continue the example, keep the same channel selected and pass the exact cursor to `list-playlist-items`.

```json
{ "cursor": "example-cursor" }
```

Send only `cursor`. Leave out `playlist` and `pageSize`, and use the same tool and channel that produced the cursor.
On this final page, YouTube returned a title but no video ID for the second item.

```json
{
  "playlistId": "PL-123",
  "items": [{ "videoId": null, "title": "補足" }],
  "nextCursor": null
}
```

If someone edits a playlist between page requests, items can appear twice or be missed.
