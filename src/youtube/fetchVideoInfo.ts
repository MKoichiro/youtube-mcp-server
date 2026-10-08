/**
 * YouTube Data API から動画情報を取得する．
 *
 * @remarks
 * 正規化済みの動画 ID を受け取り，10 秒のタイムアウトを設定して取得する．
 * 応答の JSON は解析するが，構造の検証や値の変換は行わない．
 *
 * @param videoId - 正規化済みの YouTube 動画 ID
 * @param apiKey - YouTube Data API の API キー
 * @returns API 応答の JSON を解析した，未検証の値で解決する Promise．
 * @throws HTTP 応答が成功でない場合，または通信，タイムアウト，JSON の解析で失敗した場合．
 */
export const fetchVideoInfo = async (videoId: string, apiKey: string): Promise<unknown> => {
  const url = new URL('https://www.googleapis.com/youtube/v3/videos')

  url.searchParams.set('id', videoId)
  url.searchParams.set('key', apiKey)
  url.searchParams.set('part', 'snippet,contentDetails')

  const response = await fetch(url.toString(), {
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) {
    throw new Error(`Failed to fetch video info: ${response.statusText} (code ${response.status})`)
  }

  const data = await response.json()
  return data
}
