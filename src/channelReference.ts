import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/** A channel ID accepted in tool inputs and handle lookup results. */
export const CHANNEL_ID_REGEX = /^UC[A-Za-z0-9_-]{22}$/

/** A locally validated reference. A handle still needs a YouTube lookup. */
export type ChannelReference =
  | { readonly kind: 'id'; readonly channelId: string }
  | { readonly kind: 'handle'; readonly handle: string }

const CHANNEL_URL_PREFIX = /^(?:https:\/\/)?(?:www\.)?youtube\.com(?::0*443)?\//i
const CHANNEL_PATH = /^(channel\/)?([^/]+)(?:\/(?:playlists|videos|shorts|streams))?\/?$/
const HANDLE = /^@[^\s\p{Cc}\p{Cs}/\\%?#]+$/u

/**
 * Checks a handle supplied directly or decoded from a channel URL.
 *
 * @param handle - Handle text including the leading at sign.
 * @returns The handle unchanged, or error 2009 for an invalid handle.
 */
const readHandle = (handle: string): Result<ChannelReference> =>
  HANDLE.test(handle)
    ? success({ kind: 'handle', handle })
    : failure(EN.INPUT_INVALID_CHANNEL_REFERENCE)

/**
 * Extracts a channel ID or handle from a raw reference or a YouTube channel URL.
 *
 * @remarks
 * Channel home and tab URLs can include a query or fragment. Only the identifier in the path
 * is decoded. Direct handles are plain text. This function performs no network requests.
 *
 * @param channel - Channel ID, handle, or channel URL supplied by the client.
 * @returns The channel ID or handle, or error 2009 for an unsupported reference.
 */
export const normalizeChannelReference = (channel: string): Result<ChannelReference> => {
  if (CHANNEL_ID_REGEX.test(channel)) {
    return success({ kind: 'id', channelId: channel })
  }
  if (channel.startsWith('@')) {
    return readHandle(channel)
  }

  const prefix = CHANNEL_URL_PREFIX.exec(channel)
  if (!prefix || /[\\\s\p{Cc}\p{Cs}]/u.test(channel)) {
    return failure(EN.INPUT_INVALID_CHANNEL_REFERENCE)
  }

  // Match the original path so that extra segments cannot disappear through URL normalization.
  const [path] = channel.slice(prefix[0].length).split(/[?#]/u, 1)
  const match = CHANNEL_PATH.exec(path ?? '')
  const segment = match?.[2]
  if (segment === undefined) {
    return failure(EN.INPUT_INVALID_CHANNEL_REFERENCE)
  }

  let identifier: string
  try {
    identifier = decodeURIComponent(segment)
  } catch {
    return failure(EN.INPUT_INVALID_CHANNEL_REFERENCE)
  }

  if (match?.[1] === undefined) {
    return readHandle(identifier)
  }
  return CHANNEL_ID_REGEX.test(identifier)
    ? success({ kind: 'id', channelId: identifier })
    : failure(EN.INPUT_INVALID_CHANNEL_REFERENCE)
}
