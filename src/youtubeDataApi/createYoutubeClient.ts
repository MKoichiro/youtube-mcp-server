import { youtube, type youtube_v3 } from '@googleapis/youtube'

/**
 * Creates the shared API-key client without making a network request.
 *
 * @param apiKey - Nonempty, trimmed API key verified at startup.
 * @returns The YouTube client for subsequent API calls.
 */
export const createYoutubeClient = (apiKey: string): youtube_v3.Youtube =>
  youtube({ version: 'v3', auth: apiKey })
