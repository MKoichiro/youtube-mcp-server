import { type ChannelReference, normalizeChannelReference } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { MAX_CHANNEL_HANDLES } from './inputFields.ts'

/** One entry per original position, plus the distinct targets in first-seen order. */
export interface PreparedChannelInputs {
  readonly entries: readonly {
    readonly input: string
    readonly reference: Result<ChannelReference>
  }[]
  readonly channelIds: readonly string[]
  readonly handles: readonly string[]
}

/**
 * Separates the original references from the targets that require network requests.
 *
 * @param channels - Strings accepted by the batch input schema, including duplicates.
 * @returns The input positions with individual 2009 errors and distinct lookup targets,
 * or error 2016 for the whole request if too many distinct handles remain.
 */
export const prepareChannelInputs = (
  channels: readonly string[],
): Result<PreparedChannelInputs> => {
  const channelIds = new Set<string>()
  const handles = new Set<string>()
  const entries = channels.map((input) => {
    const reference = normalizeChannelReference(input)
    if (reference.ok) {
      if (reference.data.kind === 'id') {
        channelIds.add(reference.data.channelId)
      } else {
        handles.add(reference.data.handle)
      }
    }
    return { input, reference }
  })

  if (handles.size > MAX_CHANNEL_HANDLES) {
    return failure(EN.INPUT_TOO_MANY_CHANNEL_HANDLES, {
      params: { count: handles.size, limit: MAX_CHANNEL_HANDLES },
    })
  }
  return success({ entries, channelIds: [...channelIds], handles: [...handles] })
}
