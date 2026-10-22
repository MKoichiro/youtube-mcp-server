import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../../src/logging/index.ts'
import { getVideoInfo } from '../../../src/tools/getVideoInfo.ts'
import { normalizeVideoId } from '../../../src/youtube/normalizeVideoId.ts'
import { fetchVideoResponseBody } from '../../../src/youtube/fetchVideoResponseBody.ts'
import { parseVideoInfo } from '../../../src/youtube/parseVideoInfo.ts'
import { getVideoInfoCancellationSuite } from '../../cases/unit/tools/getVideoInfoCancellation.ts'
import { caseTitle } from '../../cases/helpers.ts'
import { YTF } from '../../fixtures/youtube.ts'

const cases = getVideoInfoCancellationSuite.cases

// ログ文脈は実物を使い，記録先だけを置き換える．
vi.mock('../../../src/logging/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../src/logging/index.ts')>()),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock('../../../src/youtube/normalizeVideoId.ts')
vi.mock('../../../src/youtube/fetchVideoResponseBody.ts')
vi.mock('../../../src/youtube/parseVideoInfo.ts')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideoResponseBodyMock = vi.mocked(fetchVideoResponseBody)
const parseVideoInfoMock = vi.mocked(parseVideoInfo)

const responseData = { items: [{ id: YTF.VIDEO_ID.DEFAULT }] }

beforeEach(() => {
  vi.resetAllMocks()
  normalizeVideoIdMock.mockReturnValue({
    ok: true,
    data: YTF.VIDEO_ID.DEFAULT,
  })
  fetchVideoResponseBodyMock.mockResolvedValue({
    ok: true,
    data: responseData,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

/** 中止は一度だけ info で記録し，エラーや理由をログ項目へ渡さない． */
const expectCancelled = (): void => {
  expect(vi.mocked(logger.debug).mock.calls).toEqual([['tool.started']])
  expect(vi.mocked(logger.info).mock.calls).toEqual([
    [
      'tool.completed',
      {
        outcome: 'cancelled',
        durationMs: expect.any(Number) as unknown,
      },
    ],
  ])
  expect(logger.warn).not.toHaveBeenCalled()
  expect(logger.error).not.toHaveBeenCalled()
}

describe('getVideoInfo cancellation', () => {
  it(caseTitle(cases.preCancelled), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    controller.abort(reason)

    await expect(
      getVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY, controller.signal),
    ).rejects.toBe(reason)

    expect(normalizeVideoIdMock).not.toHaveBeenCalled()
    expect(fetchVideoResponseBodyMock).not.toHaveBeenCalled()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
    expectCancelled()
  })

  it(caseTitle(cases.pendingFetch), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'

    const pendingFetch = new Promise<never>((_resolve, reject) => {
      controller.signal.addEventListener(
        'abort',
        () => reject(new Error('private-fetch-rejection')),
        { once: true },
      )
    })
    fetchVideoResponseBodyMock.mockReturnValue(pendingFetch)

    const pending = getVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY, controller.signal)
    const rejected = expect(pending).rejects.toBe(reason)

    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      YTF.VIDEO_ID.DEFAULT,
      YTF.API_KEY.DUMMY,
      controller.signal,
    )

    controller.abort(reason)

    await rejected
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
    expectCancelled()
  })

  it(caseTitle(cases.completedFetch), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'

    fetchVideoResponseBodyMock.mockImplementation(() => {
      // データ自体は取得できていても，Tool の await 復帰時には中止済み．
      controller.abort(reason)
      return Promise.resolve({ ok: true, data: responseData })
    })

    await expect(
      getVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY, controller.signal),
    ).rejects.toBe(reason)

    expect(fetchVideoResponseBodyMock).toHaveBeenCalledOnce()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
    expectCancelled()
  })
})
