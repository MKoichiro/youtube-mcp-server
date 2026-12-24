const read = { readOnlyHint: true }
const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: false }
const destructive = { readOnlyHint: false, destructiveHint: true }

/** Expected public annotations in registration order, independent of the server implementation. */
export const publishedToolAnnotations = {
  'search-youtube': read,
  'get-video-info': read,
  'list-video-subtitles': read,
  'get-video-transcript': read,
  'analyze-video': read,
  'list-connected-channels': read,
  'get-channel-info': read,
  'get-my-channel-info': read,
  'list-my-subscriptions': read,
  'check-my-subscriptions': read,
  'list-my-playlists': read,
  'list-playlist-items': read,
  'list-my-liked-videos': read,
  'list-channel-playlists': read,
  'list-comment-threads': read,
  'list-comment-replies': read,
  'create-playlist': write,
  'add-videos-to-playlist': write,
  'remove-videos-from-playlist': destructive,
  'move-playlist-item': destructive,
  'update-playlist': destructive,
  'delete-playlist': destructive,
  'post-comment': write,
  'reply-to-comment': write,
  'update-comment': destructive,
  'delete-comment': destructive,
}

/** Expected names for transports that do not require a particular listing order. */
export const publishedNames = Object.keys(publishedToolAnnotations).sort()
