import { assert, describe, expect, it } from 'vitest'

import { checkSubtitleGroup, checkSubtitleList } from '#src/tools/videoSubtitles/checkSubtitleList'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { checkSubtitleListSuite } from '#test/cases/unit/tools/videoSubtitles/checkSubtitleList'
import { frenchAndEnglishSubtitles } from '#test/fixtures/subtitleInfo'
import { createSubtitleInventory as inventory } from '#test/fixtures/subtitleInventory'

const cases = checkSubtitleListSuite.cases
const { id, subtitles, automatic_captions } = frenchAndEnglishSubtitles
const empty = { id, live_status: 'post_live', subtitles: {}, automatic_captions: {} }

describe('checkSubtitleList', () => {
  it.each(
    caseRows(cases.order, {
      missing: {
        listed: inventory({ id, subtitles }, 'automatic'),
        expected: { status: 'missing-list', subtitleType: 'automatic' },
      },
      warning: {
        listed: inventory({ ...empty, automatic_captions: { unknown: [] } }, 'automatic'),
        expected: { status: 'incomplete-list' },
      },
      unresolved: {
        listed: inventory({ ...empty, automatic_captions: { ...automatic_captions, unknown: [] } }),
        expected: { status: 'unresolved-tags', subtitleType: 'automatic' },
      },
      unknown: {
        listed: inventory(frenchAndEnglishSubtitles, 'unknown'),
        expected: { status: 'incomplete-list' },
      },
      both: {
        listed: inventory(frenchAndEnglishSubtitles, 'both'),
        expected: { status: 'incomplete-list' },
      },
    }),
  )('$name', ({ data: { listed, expected } }) => {
    expect(checkSubtitleGroup(listed, 'automatic')).toStrictEqual(expected)
    if (listed.gaps === 'both' || listed.gaps === 'unknown') {
      expect(checkSubtitleGroup(listed, 'manual')).toStrictEqual(expected)
    }
    expect(checkSubtitleList(listed)).toStrictEqual(expected)
  })

  it(caseTitle(cases.manualFirst), () => {
    const listed = inventory({ id, subtitles: { unknown: [] } })
    expect(checkSubtitleList(listed)).toStrictEqual({
      status: 'unresolved-tags',
      subtitleType: 'manual',
    })
  })

  it.each(
    caseRows(cases.empty, {
      normal: { liveStatus: 'not_live', status: 'no-subtitles' },
      archive: { liveStatus: 'was_live', status: 'no-subtitles' },
      processing: { liveStatus: 'post_live', status: 'archive-processing' },
    }),
  )('$name', ({ data: { liveStatus, status } }) => {
    expect(checkSubtitleList(inventory({ ...empty, live_status: liveStatus }))).toStrictEqual({
      status,
    })
  })

  it(caseTitle(cases.unavailable), () => {
    const listed = inventory({ ...empty, subtitles })
    const result = checkSubtitleList(listed)
    assert(result.status === 'complete')
    expect(result.groups).toStrictEqual(listed.groups)
    expect(result.groups.manual.candidates[0]?.download.unavailableReason).toBe('noSupportedFormat')
  })

  it(caseTitle(cases.incomplete), () => {
    expect(checkSubtitleList(inventory(empty, 'automatic'))).toStrictEqual({
      status: 'incomplete-list',
    })
  })
})
