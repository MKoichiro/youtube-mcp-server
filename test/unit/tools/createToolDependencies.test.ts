import { randomUUID } from 'node:crypto'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import type { TranscriptData } from '#src/tools/getVideoTranscript/transcriptData'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseTitle } from '#test/cases/helpers'
import { createToolDependenciesSuite } from '#test/cases/unit/tools/createToolDependencies'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/auth/store/resolveAuthStore')

const cases = createToolDependenciesSuite.cases
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const problem = failure(EN.AUTH_STORE_LOCKED)
const readRecord = vi.fn(() => Promise.resolve(problem))
const withWriteLock = vi.fn(() => Promise.resolve(problem))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(resolveAuthStore).mockReturnValue(success({ readRecord, withWriteLock }))
})

describe('createToolDependencies', () => {
  it(caseTitle(cases.wiring), async () => {
    const trackCleanup = vi.fn()
    const analyze = vi.fn()
    const videoAnalysis = { analyzer: { analyze }, model: 'test-model' }
    const dependencies = createToolDependencies({ youtubeClient, videoAnalysis }, trackCleanup)

    expect(resolveAuthStore).toHaveBeenCalledExactlyOnceWith()
    expect(dependencies.youtubeClient).toBe(youtubeClient)
    expect(dependencies.videoAnalysis).toBe(videoAnalysis)
    expect(dependencies.trackCleanup).toBe(trackCleanup)
    expect(analyze).not.toHaveBeenCalled()
    expect(trackCleanup).not.toHaveBeenCalled()
    expect(readRecord).not.toHaveBeenCalled()
    expect(withWriteLock).not.toHaveBeenCalled()

    expect(await dependencies.getActiveChannelClient('read', new AbortController().signal)).toBe(
      problem,
    )
    expect(readRecord).toHaveBeenCalledExactlyOnceWith()
    expect(await dependencies.readConnectedChannels()).toBe(problem)
    expect(readRecord).toHaveBeenCalledTimes(2)
    expect(withWriteLock).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.unavailable), async () => {
    const unavailable = failure(EN.AUTH_STORE_UNAVAILABLE)
    vi.mocked(resolveAuthStore).mockReturnValue(unavailable)
    const dependencies = createToolDependencies({ youtubeClient, videoAnalysis: null }, vi.fn())
    expect(resolveAuthStore).toHaveBeenCalledExactlyOnceWith()
    expect(await dependencies.readConnectedChannels()).toBe(unavailable)
    expect(await dependencies.getActiveChannelClient('write', new AbortController().signal)).toBe(
      unavailable,
    )
    expect(readRecord).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.independent), () => {
    const trackCleanup = vi.fn()
    const services = { youtubeClient, videoAnalysis: null }
    const first = createToolDependencies(services, trackCleanup)
    const second = createToolDependencies(services, trackCleanup)
    const id = randomUUID()
    const transcript: TranscriptData = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      language: 'en',
      subtitleType: 'manual',
      segments: [],
    }

    expect(first.videoAnalysis).toBeNull()
    expect(second.videoAnalysis).toBeNull()
    expect(first.getActiveChannelClient).not.toBe(second.getActiveChannelClient)
    expect(first.store.save(id, transcript)).toBe(true)
    expect(first.store.peek(id)).toEqual(transcript)
    expect(second.store.peek(id)).toBeNull()
    expect(readRecord).not.toHaveBeenCalled()
  })
})
