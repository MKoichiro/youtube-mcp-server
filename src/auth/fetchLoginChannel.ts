import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'

import { failure, type Result } from '#lib/result/index'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import {
  type LoginChannel,
  type LoginChannelError,
  parseLoginChannel,
} from './parseLoginChannel.ts'

export type FetchLoginChannelError =
  | LoginChannelError
  | 'login-aborted'
  | 'login-timeout'
  | 'channel-access-denied'
  | 'channel-quota-exceeded'
  | 'channel-rate-limited'
  | 'channel-request-failed'

/**
 * 今回のアクセストークンで channels.list の先頭ページを取得し，登録先のチャンネルを照合する．
 *
 * @param accessToken - 認証コードの交換，または保管済みの更新トークンで再取得した，検証済みのアクセストークン．
 * @param signal - 端末でのログイン操作の中断を伝えるシグナル．
 * @returns 照合できたチャンネル，または資格情報や API の応答本文を含まない失敗理由．
 */
export const fetchLoginChannel = async (
  accessToken: string,
  signal: AbortSignal,
): Promise<Result<LoginChannel, FetchLoginChannelError>> => {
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
    )

    if (signal.aborted) {
      return failure('login-aborted')
    }
    if (response.ok) {
      return parseLoginChannel(response.data)
    }
    switch (response.error.name) {
      case EN.YOUTUBE_TIMEOUT:
        return failure('login-timeout')
      case EN.YOUTUBE_AUTH_ERROR:
      case EN.YOUTUBE_PERMISSION_ERROR:
        return failure('channel-access-denied')
      case EN.YOUTUBE_QUOTA_EXCEEDED:
        return failure('channel-quota-exceeded')
      case EN.YOUTUBE_RATE_LIMITED:
        return failure('channel-rate-limited')
      case EN.YOUTUBE_BODY_ERROR:
        return failure('invalid-channel-response')
      default:
        return failure('channel-request-failed')
    }
  } catch {
    return failure(signal.aborted ? 'login-aborted' : 'channel-request-failed')
  }
}
