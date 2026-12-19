import { searchResultUrl } from '#src/searchResult'
import { projectChannelDescription } from '#src/tools/channelDescription/projectChannelDescription'
import type { GetMyChannelInfoResult } from '#src/tools/getMyChannelInfo/schema/structuredContentSchema'
import type { ChannelMetadata } from '#src/youtubeDataApi/channels/channelDetailsSchema'

import type { ChannelInfo } from './channelInfoSchema.ts'
import type { resolveChannelInfoOptions } from './inputFields.ts'

/** Display settings resolved once per call. */
type ChannelInfoOptions = ReturnType<typeof resolveChannelInfoOptions>

/**
 * Selects public fields explicitly, even if YouTube returned private data.
 *
 * @param channel - A verified row with unabridged text.
 * @param options - Whether to include translations and how much of each description to keep.
 * @returns The public details, omitting translations unless requested and masking hidden counts.
 */
export const projectChannelInfo = (
  channel: ChannelMetadata,
  options: ChannelInfoOptions,
): ChannelInfo => {
  const { id, snippet, brandingSettings, statistics, status } = channel
  const { descriptionMaxChars, includeLocalizations } = options
  const result: ChannelInfo = {
    channelId: id,
    channelUrl: searchResultUrl('channel', id),
    title: snippet?.title ?? null,
    ...projectChannelDescription(snippet?.description, descriptionMaxChars),
    publishedAt: snippet?.publishedAt ?? null,
    country: snippet?.country ?? null,
    defaultLanguage: snippet?.defaultLanguage ?? null,
    thumbnails: Object.fromEntries(
      Object.entries(snippet?.thumbnails ?? {}).map(([size, image]) => [
        size,
        { url: image.url, width: image.width, height: image.height },
      ]),
    ),
    bannerExternalUrl: brandingSettings?.image?.bannerExternalUrl ?? null,
    unsubscribedTrailer: brandingSettings?.channel?.unsubscribedTrailer ?? null,
    topicCategories: [...(channel.topicDetails?.topicCategories ?? [])],
    keywords: brandingSettings?.channel?.keywords ?? null,
    statistics: {
      subscriberCount:
        statistics?.hiddenSubscriberCount === true ? null : (statistics?.subscriberCount ?? null),
      hiddenSubscriberCount: statistics?.hiddenSubscriberCount ?? null,
      videoCount: statistics?.videoCount ?? null,
      viewCount: statistics?.viewCount ?? null,
    },
    relatedPlaylists: { uploads: channel.contentDetails?.relatedPlaylists?.uploads ?? null },
    status: {
      privacyStatus: status?.privacyStatus ?? null,
      madeForKids: status?.madeForKids ?? null,
    },
  }
  if (includeLocalizations) {
    result.localizations = Object.fromEntries(
      Object.entries(channel.localizations ?? {}).map(([language, text]) => [
        language,
        {
          title: text.title ?? null,
          ...projectChannelDescription(text.description, descriptionMaxChars),
        },
      ]),
    )
  }
  return result
}

/**
 * Adds fields reserved for the verified owner without another playlist request.
 *
 * @param channel - Row matching the selected channel ID.
 * @param options - Resolved text settings for this request.
 * @returns Owner details with the available subscriber count and a nullable Liked videos ID.
 */
export const projectMyChannelInfo = (
  channel: ChannelMetadata,
  options: ChannelInfoOptions,
): GetMyChannelInfoResult => {
  const details = projectChannelInfo(channel, options)
  return {
    ...details,
    statistics: {
      ...details.statistics,
      subscriberCount: channel.statistics?.subscriberCount ?? null,
    },
    ownerOnly: {
      longUploadsStatus: channel.status?.longUploadsStatus ?? null,
      selfDeclaredMadeForKids: channel.status?.selfDeclaredMadeForKids ?? null,
      likedVideosPlaylistId: channel.contentDetails?.relatedPlaylists?.likes || null,
    },
  }
}
