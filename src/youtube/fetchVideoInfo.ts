// TODO: あとで正規化
// fetchVideoInfo() の返り値の型定義．
type fetchVideoInfoResult = { ok: true; data: unknown } | { ok: false; message: string }

/**
 * YouTube Data API から動画情報を取得する．
 *
 * @remarks
 * 正規化済みの動画 ID を受け取り，通信と本文の取得に 10 秒のタイムアウトを設定する．
 * 応答の JSON は解析するが，構造の検証や値の変換は行わない．
 * HTTP エラー，通信失敗，本文の読み取り・JSON 解析失敗は失敗結果として返す．
 * ログ出力は呼び出し元が担当する．
 *
 * @param videoId - 正規化済みの YouTube 動画 ID．
 * @param apiKey - YouTube Data API の API キー．
 * @returns 成功時は `{ ok: true, data }`，失敗時は `{ ok: false, message }` で解決する Promise．
 * 成功時の `data` は，JSON 解析済み・構造未検証の値．
 *
 * @example
 * ```ts
 * const result = await fetchVideoInfo('dQw4w9WgXcQ', 'YOUR_API_KEY')
 * if (result.ok) {
 *   console.log(result.data)
 * } else {
 *   console.error(result.message)
 * }
 * ```
 */
export const fetchVideoInfo = async (
  videoId: string,
  apiKey: string,
): Promise<fetchVideoInfoResult> => {
  const success = (data: unknown): fetchVideoInfoResult => ({ ok: true, data })
  const failure = (message: string): fetchVideoInfoResult => ({ ok: false, message })

  const url = new URL('https://www.googleapis.com/youtube/v3/videos')
  url.searchParams.set('id', videoId)
  url.searchParams.set('key', apiKey)
  url.searchParams.set('part', 'snippet,contentDetails')

  const signal = AbortSignal.timeout(10_000)
  const timeoutMessage = 'Failed to fetch: The request timed out after 10 seconds.'

  let response: Response
  try {
    response = await fetch(url.toString(), { signal })
  } catch {
    if (signal.aborted) {
      return failure(
        `Fetch Timeout: ${timeoutMessage} (function: ${fetchVideoInfo.name} code: XXX)`,
      )
    } else {
      return failure(
        `Failed to fetch: The request could not be completed. (function: ${fetchVideoInfo.name} code: XXX)`,
      )
    }
  }

  if (!response.ok) {
    return failure(
      `Failed to fetch: ${response.statusText} ${response.status}. (function: ${fetchVideoInfo.name} code: XXX)`,
    )
  }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    if (signal.aborted) {
      return failure(
        `Fetch Timeout: ${timeoutMessage} (function: ${fetchVideoInfo.name} code: XXX)`,
      )
    } else {
      return failure(
        `Failed to fetch: The response body could not be read or parsed as JSON. (function: ${fetchVideoInfo.name} code: XXX)`,
      )
    }
  }

  return success(data)
}
