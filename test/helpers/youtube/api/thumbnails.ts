import { YTF } from '../../../fixtures/youtube.ts'

/** 正常系の API 応答で使用するサムネイル候補． */
export type ApiThumbnailFixture = {
  url: string
  width: number
  height: number
}

/**
 * API 応答の正常なサムネイル候補を作成する．
 *
 * @returns 親オブジェクトと各候補を新規作成した，default と high の候補．
 */
export const createApiThumbnails = (): {
  default: ApiThumbnailFixture
  high: ApiThumbnailFixture
} => ({
  default: { ...YTF.THUMBNAIL.DEFAULT },
  high: { ...YTF.THUMBNAIL.HIGH },
})
