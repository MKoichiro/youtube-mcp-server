import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { type LoginChannel, parseLoginChannel } from './parseLoginChannel.ts'

/**
 * 今回のアクセストークンで channels.list の先頭ページを取得し，登録先のチャンネルを照合する．
 *
 * @param accessToken - 認証コードの交換，または保管済みの更新トークンで再取得した，検証済みのアクセストークン．
 * @param signal - 端末でのログイン操作の中断を伝えるシグナル．
 * @returns 照合できたチャンネル．操作中断を優先し，API の失敗結果とチャンネル解析の結果はそのまま返す．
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
