import { YC } from '#src/youtube/constants'
import { YTF } from '#test/fixtures/youtube'

/** 正常系の動画 URL を生成するための指定． */
export type VideoUrlOptions = {
  /** 動画 ID．省略時は YTF.VIDEO_ID.DEFAULT を使う． */
  videoId?: string
  /** URL の形式．省略時は watch を使う． */
  format?: 'watch' | 'shortened'
  /** 開始位置の秒数．指定時は t クエリに追加する． */
  startAtSeconds?: number
}

/**
 * 正常系の入力に使う HTTPS の YouTube 動画 URL を生成する．
 *
 * @remarks
 * 動画 ID の形式と，再生開始秒が非負の安全な整数であることを確認する．
 * 動画 ID の形式規則は本番側と共有する．
 * 動画の実在・公開状態は保証しない．
 * 不正なホスト，プロトコル，パスなどの入力は各テストへ直接記述する．
 *
 * @param options - 動画 ID，URL の形式，再生開始秒．
 * @returns 形式を満たすテスト用 URL．
 * @throws TypeError - 動画 ID または URL 形式の指定が不正な場合．
 * @throws RangeError - 再生開始秒の指定が不正な場合．
 */
export const createVideoUrl = (options: VideoUrlOptions = {}): string => {
  const { videoId = YTF.VIDEO_ID.DEFAULT, format = 'watch', startAtSeconds } = options

  if (!YC.VIDEO_ID_REGEX.test(videoId)) {
    throw new TypeError('Invalid fixture video ID.')
  }

  if (format !== 'watch' && format !== 'shortened') {
    throw new TypeError('Invalid fixture URL format.')
  }

  if (
    startAtSeconds !== undefined &&
    (!Number.isSafeInteger(startAtSeconds) || startAtSeconds < 0)
  ) {
    throw new RangeError('Invalid fixture start time.')
  }

  const host = format === 'watch' ? `www.${YTF.DOMAINS.WATCH}` : YTF.DOMAINS.SHORTENED
  const pathname = format === 'watch' ? '/watch' : `/${videoId}`
  const query = format === 'watch' ? [`v=${videoId}`] : []

  if (startAtSeconds !== undefined) {
    query.push(`t=${startAtSeconds}`)
  }

  const queryString = query.length === 0 ? '' : `?${query.join('&')}`

  return `https://${host}${pathname}${queryString}`
}
