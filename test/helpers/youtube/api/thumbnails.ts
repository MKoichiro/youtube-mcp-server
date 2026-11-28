import { YTF } from '#test/fixtures/youtube'

/** Thumbnail candidate used in a successful API response fixture. */
export type ApiThumbnailFixture = {
  url: string
  width: number
  height: number
}

/**
 * Create valid thumbnail candidates for an API response.
 *
 * @returns A new object with independently copied default and high thumbnail entries.
 */
export const createApiThumbnails = (): {
  default: ApiThumbnailFixture
  high: ApiThumbnailFixture
} => ({
  default: { ...YTF.THUMBNAIL.DEFAULT },
  high: { ...YTF.THUMBNAIL.HIGH },
})
