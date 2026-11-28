import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { type LoginChannel, parseLoginChannel } from './parseLoginChannel.ts'

/**
 * Use the access token to identify the channel on the first page of `channels.list`.
 *
 * @param accessToken - Validated access token from the code exchange or a verified refresh.
 * @param signal - Cancels the login request.
 * @returns The verified channel, or a cancellation, API or response validation failure.
 */
export const fetchLoginChannel = async (
  accessToken: string,
  signal: AbortSignal,
): Promise<Result<LoginChannel>> => {
  try {
    const auth = new OAuth2Client({
      credentials: { access_token: accessToken },
      useAuthRequestParameters: false,
    })
    const client = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
    const response = await requestYoutubeApi(
      (options) =>
        client.channels.list(
          {
            mine: true,
            part: ['snippet'],
            maxResults: 2,
            fields: 'items(id,snippet/title),nextPageToken,prevPageToken,pageInfo/totalResults',
          },
          { ...options, redirect: 'error' },
        ),
      signal,
      'channel-login',
    )

    if (signal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    if (!response.ok) {
      return response
    }
    return parseLoginChannel(response.data)
  } catch {
    return failure(signal.aborted ? EN.AUTH_LOGIN_ABORTED : EN.UNEXPECTED_ERROR)
  }
}
