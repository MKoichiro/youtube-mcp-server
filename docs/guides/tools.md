# YouTube MCP Server tool reference

[日本語](./ja/tools.md) · [Setup](../../README.md)

The development build for v1.9.0 provides 26 tools over both stdio and Streamable HTTP.
The published v1.8.0 package has 25 tools and does not support subtitle listing or transcript preferences.
The server needs a YouTube Data API key (`YOUTUBE_API_KEY`).
`analyze-video` also needs a Gemini API key (`YOUTUBE_MCP_GEMINI_API_KEY`).
Clients can list every tool before connecting a Google account.
A read-only grant lets you read your active channel’s details, subscriptions, and playlists.
To read or write comments or change playlists,
the active channel needs read and write access (`youtube.force-ssl`). An existing valid grant works.
See [Google connection instructions](./connections.md).

| Task                                                                 | Tool                          | Google access                                                                                           |
| -------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| Get the title, description, or duration of a public video            | `get-video-info`              | None                                                                                                    |
| List subtitle languages, types, and availability                     | `list-video-subtitles`        | None                                                                                                    |
| Read existing subtitles with timestamps                              | `get-video-transcript`        | None                                                                                                    |
| Find playlists owned by your channel, including private playlists    | `list-my-playlists`           | Read                                                                                                    |
| Read a regular playlist by ID or URL                                 | `list-playlist-items`         | None for playlists accessible with the API key. Read access for private playlists the channel can view. |
| Read Liked videos for your channel                                   | `list-my-liked-videos`        | Read                                                                                                    |
| Create an empty playlist for your channel                            | `create-playlist`             | Write                                                                                                   |
| Add videos to one of your channel's playlists or to its Liked videos | `add-videos-to-playlist`      | Write                                                                                                   |
| List a channel’s public playlists                                    | `list-channel-playlists`      | None                                                                                                    |
| Remove selected entries from your regular playlist                   | `remove-videos-from-playlist` | Write                                                                                                   |
| Edit your playlist’s original text, translations, or visibility      | `update-playlist`             | Write                                                                                                   |
| Delete a whole playlist your channel created                         | `delete-playlist`             | Write                                                                                                   |
| Read published parent comments on a video or channel (v1.3.0)        | `list-comment-threads`        | `youtube.force-ssl`                                                                                     |
| Read published replies to a parent comment (v1.3.0)                  | `list-comment-replies`        | `youtube.force-ssl`                                                                                     |
| Move an entry within your manually ordered playlist (v1.3.0)         | `move-playlist-item`          | Write                                                                                                   |
| Ask Gemini about what a public video shows or sounds like (v1.4.0)   | `analyze-video`               | None (needs a Gemini API key)                                                                           |
| Search public videos, channels, and playlists (v1.6.0)               | `search-youtube`              | None                                                                                                    |
| Check linked channels and the active posting identity (v1.7.0)       | `list-connected-channels`     | Empty list before linking                                                                               |
| Compare public channel details (v1.8.0)                              | `get-channel-info`            | No login                                                                                                |
| Inspect the active channel (v1.8.0)                                  | `get-my-channel-info`         | Read                                                                                                    |
| List subscriptions (v1.8.0)                                          | `list-my-subscriptions`       | Read                                                                                                    |
| Check subscriptions to specific channels (v1.8.0)                    | `check-my-subscriptions`      | Read                                                                                                    |
| Post a top-level comment on a video (v1.7.0)                         | `post-comment`                | `youtube.force-ssl` for the posting channel                                                             |
| Reply to a top-level comment (v1.7.0)                                | `reply-to-comment`            | `youtube.force-ssl` for the posting channel                                                             |
| Edit your own comment or reply (v1.7.0)                              | `update-comment`              | `youtube.force-ssl` for the posting channel                                                             |
| Delete your own comment or reply (v1.7.0)                            | `delete-comment`              | `youtube.force-ssl` for the posting channel                                                             |

For example, a user might ask which video in their study playlist explains how to brew tea, and when.
The client can answer in these steps.

1. Find the study playlist with `list-my-playlists` and take its `playlistId`.
2. Pass that ID to `list-playlist-items` to get the video IDs.
3. Call `get-video-info` with those IDs and use the titles and descriptions to choose a video.
4. If the video has subtitles, use `get-video-transcript` to find the relevant passage and its timestamp.
5. For what the subtitles cannot tell, such as hand movements, pass the chosen video to `analyze-video`.

To save two Liked videos, get their video IDs from `list-my-liked-videos`, then give `create-playlist` a title.
Pass the returned playlist ID and the two video IDs to `add-videos-to-playlist`.
Check that both items are `added` and open the returned `playlistUrl` to see the result.

## How to read the examples

Each input is the argument object to pass to the tool over either stdio or Streamable HTTP.
The IDs, metadata, subtitles, answers, and cursors are illustrative. The example videos have Japanese titles.

When a tool returns data, read `structuredContent` or parse the JSON in `content[0].text`.
For `get-video-info`, the shape of `structuredContent` depends on the negotiated MCP version.
`isError` reports the outcome of the whole call. A stopped write can return a result body with `isError: true`.
If the server cannot return a result body, `content[0].text` contains an explanation and an error number in brackets.
If the MCP SDK rejects the arguments during validation, it does not assign a server error number.
See [Error codes](./errors.md).

## search-youtube

Search for public videos, channels, and playlists without connecting a Google account.
Each call uses the server's YouTube Data API key to retrieve one page.
For example, this request searches all three types for "お茶" (tea) and asks for up to three results.

```json
{ "q": "お茶", "pageSize": 3 }
```

The entries in `items` follow YouTube's order. Here is a page with one result of each type.

```json
{
  "items": [
    {
      "type": "video",
      "id": "abcdefghijk",
      "url": "https://www.youtube.com/watch?v=abcdefghijk",
      "title": "お茶のいれ方",
      "description": "",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelTitle": "お茶の時間",
      "publishedAt": "2026-11-20T00:00:00Z",
      "liveBroadcastContent": "none",
      "thumbnails": {
        "medium": { "url": "https://example.com/tea.jpg", "width": 320, "height": 180 }
      }
    },
    {
      "type": "channel",
      "id": "UCabcdefghijklmnopqrstuv",
      "url": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
      "title": "お茶の時間",
      "description": null,
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelTitle": "お茶の時間",
      "publishedAt": null,
      "liveBroadcastContent": null,
      "thumbnails": {
        "default": { "url": "https://example.com/channel.jpg", "width": null, "height": null }
      }
    },
    {
      "type": "playlist",
      "id": "PL-tea",
      "url": "https://www.youtube.com/playlist?list=PL-tea",
      "title": "お茶の基本",
      "description": "お茶の選び方といれ方",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelTitle": "お茶の時間",
      "publishedAt": null,
      "liveBroadcastContent": null,
      "thumbnails": {}
    }
  ],
  "regionCode": "JP",
  "pageInfo": { "totalResults": 120, "resultsPerPage": 3 },
  "nextCursor": "next-search-page"
}
```

### Choose a result and read more pages

Each result has a resource type (`type`), its own ID (`id`), and a link to open it on YouTube (`url`).
The `channelId` identifies the publisher. For example, to check the duration of the first video, pass its `id`,
`abcdefghijk`, to `get-video-info` as shown in the next section.

| `type`     | Task                  | Where to pass `id`                                                              |
| ---------- | --------------------- | ------------------------------------------------------------------------------- |
| `video`    | Look up video details | `video` in an entry of the `videos` array for [get-video-info](#get-video-info) |
| `channel`  | Inspect a channel     | An entry in `channels` for [get-channel-info](#get-channel-info)                |
| `channel`  | Find public playlists | `channel` for [list-channel-playlists](#list-channel-playlists)                 |
| `playlist` | Read playlist entries | `playlist` for [list-playlist-items](#list-playlist-items)                      |

The title, description, publisher ID and name, publication time, and broadcast status are `null` when unknown.
An empty description stays `""`. Each size in `thumbnails` has an image URL, width, and height.
An unknown dimension is `null`. With no images, `thumbnails` is `{}`.
The response reports the viewing country in `regionCode`, the estimated total in `pageInfo.totalResults`, and
YouTube's count for this page in `pageInfo.resultsPerPage`. Each value is `null` when unavailable.

Even if `items` is empty, a string in `nextCursor` means there is another page.
Call the same tool with just that string in `cursor`.
Replace the placeholder `next-search-page` with the actual `nextCursor` value. Using the placeholder returns `2015`.

```json
{ "cursor": "next-search-page" }
```

The cursor carries the original search criteria, page size, and the position of the next page.
Avoid sharing or logging it because the search terms and location can be read from it.
A `null` value in `nextCursor` marks the last page.

### Set first-page search criteria

Supply at least one of `q`, `types`, a filter, or `order` at the top level of the input.
An empty input or `pageSize` alone returns `2014` before contacting YouTube.
Use `{"order":"date"}` alone to find recent results. To find captioned videos about brewing tea, use the caption filter.

```json
{ "q": "お茶のいれ方", "videoCaption": "closedCaption" }
```

If you omit `types`, a video filter selects videos only and `channelType` selects channels only.
Each restriction applies even for the value `"any"`.
Conflicting targets produce a [search error](./errors.md#search-youtube).
All arguments except `types` and `pageSize` are strings.
Omit unused fields. Explicit `null` values are invalid.

| Argument                            | Value                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `q`                                 | Search terms with at least one non-whitespace character. Omit to search without keywords.               |
| `types`                             | One or more of `video`, `channel`, and `playlist`. Use an array even for one type, such as `["video"]`. |
| `pageSize`                          | Integer from 1 through 50. Defaults to 50.                                                              |
| `channel`                           | Publishing channel's ID, `@handle`, or [channel URL](#list-channel-playlists).                          |
| `order`                             | `relevance`, `date`, `rating`, `viewCount`, `title`, or `videoCount`.                                   |
| `regionCode`, `relevanceLanguage`   | Viewing country (e.g. `JP`, defaults to YouTube's choice) and preferred language (e.g. `ja`).           |
| `publishedAfter`, `publishedBefore` | Earliest and latest publication times, such as `2026-10-01T00:00:00+09:00`.                             |
| `safeSearch`, `topicId`             | Restricted content filtering (`none`, `moderate`, or `strict`) and topic ID.                            |
| `channelType`                       | Channels only. Use `any` or `show`.                                                                     |

The following filters apply only to videos.
For example, use `{"channel":"@lectures","eventType":"live"}` to find live streams from a channel.
For a location search, use `m`, `km`, `ft`, or `mi` for the radius, up to 1,000 km.

| Argument                                                          | Value                                                                                                                               |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `eventType`                                                       | Broadcast status. Use `none`, `upcoming`, `live`, or `completed`.                                                                   |
| `videoCaption`                                                    | Caption availability. Use `any`, `closedCaption`, or `none`.                                                                        |
| `location`, `locationRadius`                                      | Search by the location recorded on a video. Supply both latitude and longitude (e.g. `34.9858,135.7588`) and a radius (e.g. `5km`). |
| `videoDuration`                                                   | Duration. Use `any`, `short`, `medium`, or `long`.                                                                                  |
| `videoDefinition`, `videoDimension`                               | Definition (`any`, `standard`, or `high`) and dimension (`any`, `2d`, or `3d`).                                                     |
| `videoCategoryId`, `videoType`                                    | Category ID and program type (`any`, `movie`, or `episode`).                                                                        |
| `videoLicense`                                                    | License. Use `any`, `youtube`, or `creativeCommon`.                                                                                 |
| `videoEmbeddable`, `videoSyndicated`, `videoPaidProductPlacement` | Embeddable, playable outside YouTube, and includes paid promotion, respectively. Use `"any"` or `"true"` for each.                  |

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

## list-video-subtitles

List subtitles without downloading their text for a public video that requires no login.
Pass only `video`, a video ID or supported URL string.
Uploader subtitles (`manual`) include uploader translations.
Auto-generated captions (`automatic`) use the original language.
Both subtitle tools exclude live chat and YouTube's automatic translations.

```json
{ "video": "abcdefghijk" }
```

In this example, English and Japanese are candidates for download.

```json
{
  "videoId": "abcdefghijk",
  "subtitles": [
    {
      "language": "en",
      "subtitleType": "automatic",
      "status": "candidate",
      "unavailableReason": null
    },
    {
      "language": "fr",
      "subtitleType": "manual",
      "status": "unavailable",
      "unavailableReason": "noSupportedFormat"
    },
    { "language": "ja", "subtitleType": "manual", "status": "candidate", "unavailableReason": null }
  ]
}
```

`videoId` is the normalized video ID.
`subtitles` contains the complete list, or an empty array when there are no tracks.
All four keys are required on each row. Rows with identical values for all four keys appear only once.

- `language` is a language tag string or `null` when unknown.
- `subtitleType` is `manual` or `automatic`.
- A `status` of `candidate` means `unavailableReason` is `null`. The download can still fail.
- For `unavailable`, `unavailableReason` is `noSupportedFormat` if there is no WebVTT (timed text) format,
  or `missingDownloadUrl` if none of the WebVTT entries has a download URL.

## get-video-transcript

Read existing subtitles for one public video that can be watched without signing in.
The first call requires a `video` string. You can request a transcript without listing subtitles first.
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

Both `languages` and `subtitleType` are optional on the first call.
This request selects Japanese uploader subtitles from the list above.

```json
{ "video": "abcdefghijk", "languages": ["en", "ja"], "subtitleType": "manual" }
```

| Additional fields alongside `video` | Result from the list above  | Selection rule                                                           |
| ----------------------------------- | --------------------------- | ------------------------------------------------------------------------ |
| None                                | Japanese uploader subtitles | Prefer downloadable uploader subtitles, then automatic captions.         |
| `"languages": ["en", "ja"]`         | English automatic captions  | Follow language order. Prefer uploader subtitles within each preference. |
| `"subtitleType": "automatic"`       | English automatic captions  | Only the specified type qualifies.                                       |
| Both fields as shown above          | Japanese uploader subtitles | Only uploader subtitles qualify for each language.                       |

`languages` is a nonempty array of BCP 47 language tag strings in preference order.
After normalization, duplicate tags keep their first position.
`en-GB` excludes `en-US`. Use `["en-GB", "en"]` to allow any English track as a second choice.
A requested script must also be explicit.
Traditional Chinese (`zh-Hant`) excludes `zh-TW` and Simplified Chinese (`zh-Hans`).
Variants or extensions in a preference require an exact tag match. Unknown languages never match a preference.
`subtitleType` accepts `manual` or `automatic`.
An empty array, a string for `languages`, tags such as `en_US` or `und`, `null` and unknown keys fail validation.

Without language preferences, if the chosen type has multiple distinct known language tags, the server prefers
an exact match to the default audio language, then a match on the base language.
The first call checks subtitles again, so they can change after listing. A failed download ends the request.

If there are no tracks, the error is `3109`. With the tracks above, `"languages": ["fr"]` returns `3119` because
no matching track is downloadable. The response sets `isError: true` and includes the full list in both
`structuredContent` and the JSON text.

```json
{
  "videoId": "abcdefghijk",
  "error": { "code": 3119, "message": "No downloadable subtitles match the requested criteria." },
  "subtitles": [
    {
      "language": "en",
      "subtitleType": "automatic",
      "status": "candidate",
      "unavailableReason": null
    },
    {
      "language": "fr",
      "subtitleType": "manual",
      "status": "unavailable",
      "unavailableReason": "noSupportedFormat"
    },
    { "language": "ja", "subtitleType": "manual", "status": "candidate", "unavailableReason": null }
  ]
}
```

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

Pass only `cursor`, omitting `video` and both preferences. The same server process reads the saved transcript.
It expires 30 minutes after storage or the last successful use. A restart or eviction to enforce the cache limits
(100 transcripts and 64 MiB total) can also invalidate it.
If you receive error `3117`, start again with the original `video` and preferences.

## analyze-video

Added in v1.4.0, this tool sends the video and audio of a range of one public video to Gemini and returns the answer
to a question with the scenes that support it.
For questions that the speech or the video details can answer, use `get-video-transcript` or `get-video-info` first.
They do not use Gemini, so they cost nothing on Gemini and return quickly.
Use `analyze-video` for what the picture itself shows, such as slides, text on the screen, or people's movements,
and for sounds other than speech.

To use it, set your Gemini API key in the server's `YOUTUBE_MCP_GEMINI_API_KEY` environment variable.
Without the key, the tool is still listed and a call returns `3401`. Other tools keep working.
Gemini bills the analysis to the account that issued the key, and may charge even when a call times out or is canceled.
`YOUTUBE_MCP_GEMINI_MODEL` selects the model. The default is `gemini-4-hydrogen`.
See [Setup](../../README.md).

This input analyzes the video from the start with the default settings.

```json
{ "video": "abcdefghijk", "question": "When is hot water poured into the teapot?" }
```

| Key               | Type, default, and behavior                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `video`           | Required. A video ID or a [video URL](#accepted-video-urls) string. Specify a public video.                          |
| `question`        | Required. A question about what the video shows or what can be heard. Must contain a non-whitespace character.       |
| `startSeconds`    | Number, 0 or greater. Where analysis begins, in seconds from the start of the video. Defaults to 0.                  |
| `endSeconds`      | Positive number. Where analysis ends. Defaults to the end of the video. One call may stop earlier at its limit.      |
| `fps`             | Number greater than 0 and up to 24. Frames sent per second. Omit it to use Gemini's default of one frame per second. |
| `mediaResolution` | `low`, `medium`, or `high`. Resolution of each frame. Omit it to use Gemini's default.                               |

Seconds can have fractions.
With Gemini 3 and 4 models, `low` and `medium` use the same number of tokens per frame.

This is an example of the output.

```json
{
  "videoId": "abcdefghijk",
  "answer": "Hot water is poured into the teapot from about 0:42.",
  "evidence": [
    {
      "startSeconds": 42,
      "endSeconds": 51,
      "description": "Hot water is poured from a kettle into the teapot."
    }
  ],
  "analyzedRange": { "startSeconds": 0, "endSeconds": 90 },
  "videoDurationSeconds": 90,
  "settings": { "fps": null, "mediaResolution": null, "model": "gemini-4-hydrogen" }
}
```

All six keys are always present.
`answer` is Gemini's answer, returned unchanged.
`evidence` lists the scenes that support the answer and is `[]` when Gemini cites none.
For scene times, use `startSeconds` and `endSeconds` in `evidence`, which count seconds from the start of the original
video, not times written in `answer`.
Evidence times are returned as Gemini gave them and can fall outside `analyzedRange`.
`analyzedRange` is the range sent to Gemini, and `videoDurationSeconds` is the video length in seconds that YouTube
reported.
`settings` shows the settings and model sent to Gemini. An omitted `fps` or `mediaResolution` is `null`.

### Range per call and continuing

How long one call can analyze depends on the estimated tokens for the video and audio, so it changes with `fps` and
`mediaResolution`.

| Settings                                   | Longest range per call |
| ------------------------------------------ | ---------------------- |
| Default (both omitted), `low`, or `medium` | 900 seconds            |
| `fps: 0.5`                                 | 1,379 seconds          |
| `fps: 2`                                   | 530 seconds            |
| `fps: 3`                                   | 376 seconds            |
| `mediaResolution: "high"`                  | 311 seconds            |
| `fps: 24` and `mediaResolution: "high"`    | 14 seconds             |

When the limit would leave less than 2 seconds, the call includes that remainder.
If `analyzedRange.endSeconds` is less than `videoDurationSeconds`, more of the video remains.
To continue, call again with the same arguments and `startSeconds` set to that value.
For example, a 3,600-second video analyzed with the default settings returns an `analyzedRange` of 0 to 900 seconds
on the first call. The second call uses these arguments.

```json
{
  "video": "lecture0123",
  "question": "When does the architecture diagram slide appear?",
  "startSeconds": 900
}
```

When the range has no matching scene, Gemini may say so and return `[]` for `evidence`.
Calls in quick succession can reach Gemini's per-minute limit and return `3404`. Wait before calling again.

### When a call fails

| Situation                                                                       | Error  | What to do                                                  |
| ------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------- |
| The start is not before the end of the video, or the end is not after the start | `2011` | Choose a range within the video length shown in the message |
| The video is live or upcoming, so its length is unknown                         | `3411` | Call again after the stream ends                            |
| Gemini does not accept the video, for example a members-only video              | `3405` | Specify a public video                                      |
| The range starts in the last few seconds of the video                           | `3406` | Start earlier                                               |
| Gemini does not answer within 50 seconds                                        | `3407` | Narrow the range, or lower `fps` or `mediaResolution`       |

YouTube can report a video 1 second longer than the player shows.
Gemini rejects a range that starts in that last second, so the call returns `3406`.
For other errors, see [Error codes and recovery](./errors.md).

## Accepted video URLs

`get-video-info`, `list-video-subtitles`, `get-video-transcript`, `analyze-video`,
and entries in `add-videos-to-playlist`'s `videos` array
accept an 11-character video ID made up of ASCII letters, digits, `_`, or `-`.
They also accept HTTP and HTTPS URLs in the following forms. Replace `ID` with the video ID.

| Host                                               | Path                                                          |
| -------------------------------------------------- | ------------------------------------------------------------- |
| `youtube.com`, `www.youtube.com`, `m.youtube.com`  | `/watch?v=ID`, `/shorts/ID`, `/live/ID`, `/embed/ID`, `/v/ID` |
| `music.youtube.com`                                | `/watch?v=ID`                                                 |
| `youtu.be`, `www.youtu.be`                         | `/ID`                                                         |
| `youtube-nocookie.com`, `www.youtube-nocookie.com` | `/embed/ID`                                                   |

A start time or `list` parameter on a video URL still identifies a single video for these tools.

## list-comment-threads

Read published top-level comments on one video or across a channel.
Both comment listing tools use the selected channel's Google connection with the `youtube.force-ssl` scope.
If the server reports `3201`, connect a channel. For `3236`, reconnect the same channel and grant the
requested scope. See [Google connection instructions](./connections.md).

For one video, pass its ID or supported URL in `video`. The default `order` is `time`. Use `relevance`
to read in YouTube's relevance order. To read across videos, pass a channel ID, channel URL, or
`@handle` in `channel` instead of `video`. Channel listings support only `time`.
On the first page of either comment listing tool, `pageSize` is the maximum number of rows to request
(1–100, default 20).

```json
{ "video": "abcdefghijk", "order": "relevance", "pageSize": 20 }
```

The result contains `threads` and `nextCursor`. Each row identifies the video (`videoId`), the thread
containing the parent and its replies (`threadId`), and the parent comment itself (`parentCommentId`).
Always use `parentCommentId` to read replies, even when it has the same value as `threadId`.
If a saved row lacks `threadId`, fetch the parent comments again. If your client rejects extra fields,
update its row schema to include `threadId` as a required string.

`totalReplyCount` is the number of replies at retrieval time, or `null` when unknown.
Read `text` for the full plain-text body with line breaks. On both parent and reply rows, `likeCount`
is the number of likes, and `viewerRating` is the selected channel's rating (`like`, `dislike`, or
`none` for no rating). A count of `0` is known. An unavailable value is `null`. When both IDs are present,
matching `authorChannelId` and `videoChannelId` values identify a comment by the video's channel.
Other row fields are `textOriginal`, `imageUrl`, `publishedAt`, `updatedAt`, `authorDisplayName`, and `authorChannelUrl`.
The attachment URL in `imageUrl` is temporary. These keys remain present with `null` when the information is unavailable.

## list-comment-replies

To read the published replies to a parent comment, pass the `parentCommentId` from its thread row.
For example, if the row has `threadId` set to `thread-2` and `parentCommentId` set to `parent-1`, pass these arguments.

```json
{ "parentCommentId": "parent-1", "pageSize": 20 }
```

The result contains `parentCommentId`, `replies`, and `nextCursor`. Each row's `commentId` identifies a
reply to that parent. Replies follow YouTube's order. Held replies are excluded even if the selected
channel can moderate them.

For example, this reply page has no published rows but still has a continuation.

```json
{ "parentCommentId": "parent-1", "replies": [], "nextCursor": "replies-page-2" }
```

To continue, pass `nextCursor` unchanged as the **only** argument to the tool that returned it.
Call `list-comment-replies` again with these arguments.

```json
{ "cursor": "replies-page-2" }
```

Keep the parent listing’s cursor separately. If `list-comment-threads` returned `"threads-page-2"`,
resume that tool with `{ "cursor": "threads-page-2" }`. Both listings end at `nextCursor: null`.
A cursor for another tool or viewing channel returns `2010`. If the channel changes during a request,
`3210` asks you to try again. Start with the first-page arguments for the selected channel.
Disabled comments return `3013`. If YouTube cannot retrieve the requested target (`3014`), check its ID
and the selected channel’s access.

## get-channel-info

Compare public channels without linking a Google account.
Pass a channel result's `id` from [search-youtube](#search-youtube) or a video's publisher `channelId` in `channels`.
This example requests original and translated titles and omits descriptions.

```json
{
  "channels": ["@walk"],
  "includeLocalizations": true,
  "descriptionMaxChars": 0
}
```

```json
{
  "results": [
    {
      "input": "@walk",
      "result": {
        "channelId": "UCabcdefghijklmnopqrstuv",
        "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
        "title": "Walks",
        "publishedAt": "2012-01-01T00:00:00Z",
        "country": "JP",
        "defaultLanguage": "en",
        "localizations": {
          "ja": {
            "title": "散歩"
          }
        },
        "thumbnails": {},
        "bannerExternalUrl": null,
        "unsubscribedTrailer": "abcdefghijk",
        "topicCategories": [],
        "keywords": null,
        "statistics": {
          "subscriberCount": "1200",
          "hiddenSubscriberCount": false,
          "videoCount": "8",
          "viewCount": null
        },
        "relatedPlaylists": {
          "uploads": null
        },
        "status": {
          "privacyStatus": "public",
          "madeForKids": null
        }
      },
      "error": null
    }
  ]
}
```

Use an array even for one channel. Pass 1 to 50 IDs, `@handles` or supported URLs with at most ten distinct handles.
Examples include `https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv` and `https://www.youtube.com/@walk/videos`.
The `results` array preserves input order and duplicates. Each entry contains the original input, either details in
`result` or a code and message in `error`, and `null` in the other field.

- `publishedAt` is the channel creation time. Pass `unsubscribedTrailer`, the trailer video ID for non-subscribers,
  to [get-video-info](#get-video-info) when present.
- Counts in `statistics` are decimal strings. `videoCount` counts public videos. Unavailable counts and a hidden
  public subscriber count are `null`.
- Omit `includeLocalizations` for original text only. Set it to `true` to keep the original and add
  `localizations` keyed by language. This object is empty when no translations are available.
- The four channel and subscription tools apply `descriptionMaxChars` (default 500) to each description
  separately, including translations, the subscriber’s description, and the destination channel’s description.
  `descriptionTruncated` is true only when text was shortened.
  Use `-1` for full text or `0` to omit both `description` and `descriptionTruncated`.
  With a nonzero limit, missing text yields `null` and `false`, respectively.

## get-my-channel-info

Inspect the one linked channel selected in this environment.
Check `activeChannelId` in [list-connected-channels](#list-connected-channels) first.
Start with `{}` or use the same `includeLocalizations` and `descriptionMaxChars` settings as for public details.

The result contains the channel fields directly and adds `ownerOnly`. This excerpt shows the value of `ownerOnly`.

```json
{
  "longUploadsStatus": "allowed",
  "selfDeclaredMadeForKids": false,
  "likedVideosPlaylistId": "LL0123456789012345678901"
}
```

These fields describe eligibility for long uploads, the owner's audience setting and the Liked videos playlist ID.
Unknown values are `null`. Public details for the same channel omit `ownerOnly`.

## list-my-subscriptions

Read one page of the active channel's subscriptions.
The first call can use `{}`. Set `pageSize` to 1–50 (default 50) and choose an `order` of `relevance` (default),
`alphabetical` or `activity` (activity on the subscribed channels).

```json
{
  "order": "activity",
  "pageSize": 1,
  "descriptionMaxChars": 0
}
```

```json
{
  "activeChannelId": "UC0123456789012345678901",
  "subscriber": null,
  "subscriptions": [
    {
      "subscriptionId": "subscription-1",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
      "channelTitle": "Walks",
      "thumbnails": {},
      "subscribedAt": "2023-05-01T00:00:00Z",
      "totalItemCount": 12,
      "hasNewContent": true,
      "activityType": "uploads"
    }
  ],
  "pageInfo": {
    "totalResults": 2,
    "resultsPerPage": 1
  },
  "exceedsListingLimit": false,
  "nextCursor": "next-subscription-page"
}
```

`activeChannelId` identifies the subscriber. `subscriber` holds its display information or `null` if unavailable.
Each `subscriptionId` identifies the subscription itself. Pass the entry's `channelId` to
[get-channel-info](#get-channel-info) for details about the destination. In this example, the subscription began
in 2023 (`subscribedAt`) and the channel opened in 2012. The approximate content count (`totalItemCount`) is 12
and the channel has 8 public videos.

`hasNewContent` is `true` for new content, `false` for none and `null` when unknown.
`activityType` covers all public activity (`all`), uploads only (`uploads`) or an unknown scope (`null`).
The `activity` order does not indicate how many videos are unwatched or when the subscription began.

To continue, pass only the previous `nextCursor` as `cursor`, for example `{"cursor":"next-subscription-page"}`.
A null `nextCursor` ends the available pages in that order. Each order exposes at most 1,000 entries.
`exceedsListingLimit` is true if the reported `pageInfo.totalResults` exceeds 1,000, false at or below the limit,
and `null` for an unknown total. You can check a channel directly even if it never appeared in the list.

## check-my-subscriptions

Check whether the active channel subscribes to specific channels.
The `channels` format and limits match [get-channel-info](#get-channel-info). No prior listing or cursor is required.

```json
{
  "channels": ["UCabcdefghijklmnopqrstuv", "@travel", "@unknown"],
  "descriptionMaxChars": 0
}
```

```json
{
  "activeChannelId": "UC0123456789012345678901",
  "subscriber": null,
  "results": [
    {
      "input": "UCabcdefghijklmnopqrstuv",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "status": "subscribed",
      "subscription": {
        "subscriptionId": "subscription-1",
        "channelId": "UCabcdefghijklmnopqrstuv",
        "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
        "channelTitle": "Walks",
        "thumbnails": {},
        "subscribedAt": "2023-05-01T00:00:00Z",
        "totalItemCount": 12,
        "hasNewContent": true,
        "activityType": "uploads"
      },
      "error": null
    },
    {
      "input": "@travel",
      "channelId": "UC0123456789012345678902",
      "status": "notSubscribed",
      "subscription": null,
      "error": null
    },
    {
      "input": "@unknown",
      "channelId": null,
      "status": "unknown",
      "subscription": null,
      "error": {
        "code": 3235,
        "message": "Channel not found. Check the channel ID, handle, or URL."
      }
    }
  ]
}
```

| `status`        | Meaning                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| `subscribed`    | The subscription is verified. `subscription` has the same shape as a listing entry.      |
| `notSubscribed` | The channel exists and a complete targeted lookup found no subscription.                 |
| `unknown`       | The check was inconclusive. Read `error`. An unresolved ID also leaves `channelId` null. |

A completed lookup with no matching channel, as in this example, leaves `isError` false.
A request failure can set `isError` to true and still preserve verified entries in a batch.
See [error handling and retries](./errors.md#channel-details-and-subscriptions).

## list-connected-channels

Pass an empty object `{}` to list the channels linked in the server environment.
In this example the active channel is Study.

```json
{
  "activeChannelId": "UC0123456789012345678901",
  "channels": [
    {
      "channelId": "UC0123456789012345678901",
      "channelTitle": "Study"
    }
  ]
}
```

`channels` follows registration order. Each `channelTitle` is the current public title, or `null` if unavailable.
Use `channelId` to distinguish identical names. Check which ID matches `activeChannelId`.
With no linked channels, `channels` is empty and `activeChannelId` is `null`.
A failed title lookup can return `isError: true` with the list, available titles and an `error`.
An unreadable credential store or a new registration during the lookup prevents returning a list.

### Before writing a comment

Each of the following four tools performs one action per call.
For example, when asked to answer a question on a video, follow these steps.

1. Check the posting channel. To switch, run `auth use` in the server terminal and
   [list the channels](#list-connected-channels) again.
2. The AI client shows the user the video title, uploader, posting channel, parent comment and exact proposed reply.
   For a new post, show the full text. For an edit, show the old and new text. For deletion, show the text to delete.
   Obtain explicit approval for each action before calling the tool.
3. Pass the confirmed `activeChannelId` as `expectedActiveChannelId`. The server checks the selection when it
   receives the request and again before sending it. A mismatch stops the write. This input cannot switch channels.

All keys in each input example are required. Null values and extra keys are invalid.
`video` accepts a video ID or a supported URL. `text` is the complete text to send.
It must contain a non-whitespace character. Line breaks and surrounding spaces are preserved.

## post-comment

Post a top-level comment on a video.

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "text": "What is the name of this bridge?"
}
```

On success, `status` is `posted`. The result identifies the thread by `threadId` and the parent by `commentId`.
The parent has no parent of its own, so `parentCommentId` is `null`.

```json
{
  "status": "posted",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "topLevel",
  "commentId": "parent-1",
  "parentCommentId": null,
  "authorChannelId": "UC0123456789012345678901",
  "moderationStatus": "published",
  "textMatches": true,
  "returnedText": null,
  "error": null
}
```

## reply-to-comment

Take `videoId` as `video`, plus `threadId` and `parentCommentId` from the same [parent row](#list-comment-threads).
When using the post result above, pass its `commentId` as `parentCommentId`. You cannot address a reply directly.

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "threadId": "thread-2",
  "parentCommentId": "parent-1",
  "text": "It is Togetsukyo Bridge."
}
```

This reply was created and is awaiting review. You can use the reply's own `commentId` to edit or delete it
even while it is absent from the public list.

```json
{
  "status": "replied",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "parentCommentId": "parent-1",
  "authorChannelId": "UC0123456789012345678901",
  "moderationStatus": "heldForReview",
  "textMatches": true,
  "returnedText": null,
  "error": null
}
```

### Reading a creation result

- `moderationStatus` is `published`, `heldForReview`, `likelySpam`, `rejected`, or `unknown`.
  A rejection for publication is distinct from a rejected write request.
- `authorChannelId` is the author ID in the creation response, or `null` if unavailable.
- `textMatches` is `true` for an exact match, `false` for different text, or `null` if the original is unavailable.
  Only a confirmed difference returns the original in `returnedText`. Otherwise it is `null`.
  Sending a held comment or a comment with different text again can create a duplicate.

If a new comment is missing from the list, check the creation result first.
A `posted` or `replied` result with `moderationStatus` set to `published` can precede the list update.
With `heldForReview`, YouTube accepted the comment. The public lists omit it even for its author while it is held.
A `failed` result means YouTube rejected the request.
In a test with comments disabled, listing returned `3013` and posting returned `3009`.
Code `3009` alone does not identify the cause.

## update-comment

Replace the complete text of your own comment or reply. For `commentType` set to `topLevel`, use the parent's ID
in `commentId`. For `reply`, use the reply's own ID. An edit can overwrite changes made on another device.
Comments with an attached image or GIF cannot be edited.

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "text": "It is Togetsukyo Bridge in Kyoto."
}
```

Only a matching target and exact original text confirm an edit as `updated`. A mismatch in the text gives
`unconfirmed`. If the target was verified, `returnedText` contains the different original text.

```json
{
  "status": "updated",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "parentCommentId": "parent-1",
  "authorChannelId": "UC0123456789012345678901",
  "moderationStatus": "heldForReview",
  "returnedText": null,
  "error": null
}
```

## delete-comment

Identify your own comment as for an edit and omit the text. Even a video owner cannot delete another author's
comment with this tool. Before asking for approval, explain that deleting a parent can make replies by other
people disappear from both YouTube and API results. The server sends one deletion for the specified ID.
It does not delete individual replies or fetch the thread again. A missing reply does not establish whether
YouTube deleted the reply itself.

After you delete a reply, it may disappear from the reply list before the parent's `totalReplyCount` changes.
Do not repeat the deletion based on the count alone.

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1"
}
```

A confirmed deletion returns `deleted` and omits visibility and text fields.

```json
{
  "status": "deleted",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "parentCommentId": "parent-1",
  "authorChannelId": "UC0123456789012345678901",
  "error": null
}
```

For all four operations, `notExecuted` means the write stopped before dispatch, `failed` means YouTube refused
the request, and `unconfirmed` means its effect is unknown. After `unconfirmed` or an interruption, check YouTube
before considering another request. See [error recovery](./errors.md#comment-writes).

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

## list-channel-playlists

List a channel's public playlists using the server's API key. Pass the channel ID, its `@handle`, or its YouTube
channel URL in `channel`. Channel home URLs and the `/playlists`, `/videos`, `/shorts`, and `/streams` tabs work with
either `youtube.com/@handle` or `youtube.com/channel/ID`. For a video's creator, use `result.channelId` from
`get-video-info`. If the user gives only a display name, ask for the channel URL.

```json
{ "channel": "@lectures", "pageSize": 1 }
```

A page with one public playlist looks like this.

```json
{
  "channelId": "UCabcdefghijklmnopqrstuv",
  "playlists": [{ "playlistId": "PL-study", "title": "Study", "itemCount": 3 }],
  "nextCursor": null
}
```

The result contains the resolved `channelId`, `playlists`, and `nextCursor`. Each public playlist has the same three
fields as a `list-my-playlists` row. Pass a non-null `playlistId` to `list-playlist-items` to open that playlist.
Keep following `nextCursor` even if a page contains `playlists: []`. If all pages are empty and the final cursor is
`null`, the channel has no public playlists.
If the channel cannot be retrieved, the call returns an error such as `3235`.

On December 4, 2026, the v1.2.0 development build followed a public channel through five pages. A channel with only
unlisted and private playlists returned an empty list.
After one playlist was made public, the public list contained its ID.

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
  "items": [
    {
      "playlistItemId": "item-A",
      "playlistPosition": 1,
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方"
    }
  ],
  "nextCursor": "example-cursor"
}
```

The example retrieves the first of two items. `playlistId` is a string on every page.
Each row in `items` represents one occurrence in playlist order. Every row has four keys.
`playlistItemId` identifies this entry, `videoId` identifies the video, and `title` is its title. These three values
are strings. `playlistPosition` is an integer counting from 1 in the full playlist, including entries on earlier pages.
Each of the four values can independently be `null` when unavailable. Entries with missing values stay in the array.
An accessible but empty playlist returns `items: []`. A missing or inaccessible playlist fails the call.

A playlist ID can contain ASCII letters, digits, `_`, and `-`. It has no required prefix or fixed length.
For a URL, use `https://www.youtube.com/playlist` with exactly one valid `list` parameter.
Other query parameters and fragments are ignored. A watch URL such as `/watch?v=ID&list=…` is not a playlist page URL.

### Find every occurrence of a video

Pass `playlist` and a `match` array of 1–10 video IDs or URLs. The search reads all matching entries in playlist order
in one call. Leave out `pageSize` and `cursor`. This example finds both occurrences of the tea video in a playlist.

```json
{ "playlist": "PL-study", "match": ["abcdefghijk"] }
```

```json
{
  "playlistId": "PL-study",
  "items": [
    {
      "playlistItemId": "item-A",
      "playlistPosition": 1,
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方"
    },
    {
      "playlistItemId": "item-C",
      "playlistPosition": 3,
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方"
    }
  ],
  "nextCursor": null,
  "inputErrors": []
}
```

Each match includes an entry ID, a position in the full playlist, and a video ID. Only the title can be `null`.
A valid video with no occurrences contributes no rows. For each invalid reference, `inputErrors` contains the original
`input` and an `error` with `code` and `message`. Valid references still return their matches.
If every reference is invalid,
`items` is empty and the server skips the lookup. A lookup failure returns an error without a partial list.
Searching leaves the playlist unchanged. Use the selected entry IDs with `remove-videos-from-playlist`.
Pass one entry ID to [move-playlist-item](#move-playlist-item) to change its position.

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

Each Liked videos row has two required keys, `videoId` and `title`. Each value is a string or `null` if unavailable.
The array preserves playlist order and duplicate entries.
`nextCursor: null` means you reached the end available through the API. A failure getting a page is an error.
If YouTube supplies no Liked videos playlist ID for the channel, the tool returns error `3234`.

On December 1, 2026, the development build retrieved 13 items in one page for one channel, without missing IDs
or titles. The count and the first and last items matched the channel's YouTube screen. Other channels can differ
in size and in how much of their history the API exposes.

## Read subsequent playlist pages

For a paginated listing, all four playlist reading tools accept an integer `pageSize` from 1 to 50 on the first call.
The default is 50.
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
  "items": [
    { "playlistItemId": "item-B", "playlistPosition": 2, "videoId": null, "title": "補足" }
  ],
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

## remove-videos-from-playlist

Remove selected occurrences of videos from a regular playlist created by the connected channel.
This requires write access.
The source videos, other occurrences, and entries in other playlists remain available. An empty playlist still exists.

1. Find the video with `list-playlist-items` using `match`. If there is one match, its `playlistItemId` identifies it.
2. If the request could mean several occurrences, show their `playlistPosition` values and ask which to remove.
   In the example above, “the second occurrence” is at position 3 and has ID `item-C`. For “all occurrences of this
   video,” select every entry ID for that video.
3. Pass the list ID or URL and the selected `playlistItemIds`. The tool processes each distinct ID once, in order
   of first appearance.

```json
{ "playlist": "PL-study", "playlistItemIds": ["item-C"] }
```

```json
{
  "playlistId": "PL-study",
  "items": [{ "playlistItemId": "item-C", "status": "removed", "error": null }],
  "stopReason": null
}
```

| Item `status` | Meaning                                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `removed`     | YouTube confirmed removal of the selected entry.                                                                                       |
| `notFound`    | The entry was absent from this playlist at the membership check. No deletion was sent for it.                                          |
| `failed`      | YouTube rejected the deletion. If the entry disappeared after the membership check (`3306`), processing continues with the next entry. |
| `unconfirmed` | The server sent the deletion and could not establish its outcome (`3304`).                                                             |
| `notExecuted` | The server stopped before sending a deletion for this entry.                                                                           |

Each row has `playlistItemId`, `status`, and `error`. Only `failed` and `unconfirmed` carry a public error.
`stopReason` is `null` on completion or contains the operation-wide error. After a stop or disconnection, repeat
`list-playlist-items` with the same `match` and compare the remaining entry IDs with your selection before retrying.
Position numbers can shift after a removal.

## move-playlist-item

Move one entry in a manually ordered playlist owned by the selected channel. The channel needs write access.
Each occurrence of a video has its own `playlistItemId`.

1. Call `list-playlist-items` with `{ "playlist": "PL-study", "match": ["abcdefghijk"] }`.
   In the example above, the same video occurs in positions 1 (`item-A`) and 3 (`item-C`).
2. To move the second occurrence to the front, pass `item-C` and destination `1`.
   `playlistPosition` counts from 1 in the full playlist, up to its current item count.

```json
{ "playlist": "PL-study", "playlistItemId": "item-C", "playlistPosition": 1 }
```

```json
{
  "playlistId": "PL-study",
  "playlistItemId": "item-C",
  "status": "moved",
  "playlistPosition": 1,
  "error": null
}
```

| `status`      | Meaning and next step                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moved`       | YouTube confirmed the position in `playlistPosition`. Requesting the current position can also succeed.                                                                                                    |
| `notExecuted` | No update was sent. For `3311`, check that the entry still belongs to the playlist and that the destination is within range.                                                                               |
| `failed`      | YouTube rejected the update. For `3310`, follow the specific guidance in `error.message`, such as enabling manual ordering.                                                                                |
| `unconfirmed` | The update was sent and may have taken effect (`3304`). Repeat the original `list-playlist-items` search and check the current position of the same `playlistItemId` before deciding whether to try again. |

Only `moved` includes the confirmed `playlistPosition`. For the other three statuses, the result contains
the playlist and entry IDs and an `error` object with `code` and `message`. If the client cancels or
disconnects during the move, reconnect and check the same entry ID.

## update-playlist

Edit a regular playlist created by the selected channel with write access. Supply `playlist` (ID or URL) and at least
one of `title`, `description`, `originalLanguage`, or `privacyStatus`.
The original text is the playlist's main title and description. Translations have their own titles and descriptions.
This example changes only the original title.

```json
{ "playlist": "PL-study", "title": "Summer lectures" }
```

Omit `targetLanguage` to edit the original. To edit an existing Japanese translation, specify `"targetLanguage": "ja"`.
The title and description can be changed separately or together in one call. Omit a field to keep it. An empty string
clears the selected description. A supplied title must contain a non-whitespace character.

| Requested change                     | Arguments besides `playlist`                                               |
| ------------------------------------ | -------------------------------------------------------------------------- |
| Change only the Japanese description | `{"targetLanguage":"ja","description":"夏学期の資料"}`                     |
| Change both Japanese text fields     | `{"targetLanguage":"ja","title":"夏学期","description":"第1回からの講義"}` |
| Clear only the Japanese description  | `{"targetLanguage":"ja","description":""}`                                 |
| Clear only the original description  | `{"description":""}`                                                       |
| Make the playlist accessible by link | `{"privacyStatus":"unlisted"}`                                             |

Use a BCP 47 language tag such as `en` or `ja`. To set or change the original language on its own, pass
`{"playlist":"PL-study","originalLanguage":"en"}`. If the new language has no translation, the original text keeps
its title and description under the new language. If it already has a translation, that translation becomes the
original and the former original is kept as a translation in its previous language. When the same call also edits
text, `targetLanguage` selects the text **after** the language change. Omitting it or specifying the new original
language edits the new original.

To add a translation, supply its language and title. The description is optional. If the original language is unset,
specify it too. This example adds the first Japanese translation to an English original.

```json
{ "playlist": "PL-study", "originalLanguage": "en", "targetLanguage": "ja", "title": "夏学期" }
```

Once Japanese is registered, you can edit its description alone. A missing title for a new translation or a missing
original language needed to add it returns `3309` before the update is sent. `privacyStatus` accepts `private`,
`unlisted`, or `public` and applies to the whole playlist.

On success the result is `{"playlistId":"PL-study","status":"updated","error":null}`. On failure, the result for a
valid playlist ID has `error.code` and `error.message`. `notExecuted` means the update was never sent, `failed` means
YouTube rejected it, and `unconfirmed` (`3304`) means the outcome is unknown after sending. For `3308` (YouTube
rejected a conflicting update) or an unconfirmed result, open that playlist on YouTube and check the current
settings before deciding which changes are still needed.

## delete-playlist

Delete a whole regular playlist created by the selected channel. This requires write access. If several playlists
share a title, use `list-my-playlists` and identify the intended playlist by ID before deletion.
Pass its ID or URL in `playlist`.

```json
{ "playlist": "PL-study" }
```

YouTube's confirmation gives `{"playlistId":"PL-study","status":"deleted","error":null}`. The videos remain on
YouTube and other playlists keep their entries. To retain the playlist and remove selected entries, use
`remove-videos-from-playlist`.

For a valid playlist ID the other statuses are `notExecuted`, `failed`, and `unconfirmed`, with a public `error` as
for `update-playlist`. After `unconfirmed` or a disconnection, check all pages of `list-my-playlists` for that ID
and open the playlist on YouTube before deciding whether to send another deletion.

On December 4, 2026, the v1.2.0 development build on Windows received HTTP `204` when deleting one of two
playlists with the same title. A separate read confirmed that the selected ID was gone and the other playlist and its
entries were still available.
