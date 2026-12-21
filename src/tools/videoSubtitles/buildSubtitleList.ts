import type { SubtitleGroup } from '#src/ytDlp/subtitles/collectSubtitleCandidates'

import type { SubtitleRow } from './subtitleRowSchema.ts'

/**
 * Compares all public fields, using UTF-16 code units for languages and reason codes.
 *
 * @param left - First public row.
 * @param right - Second public row.
 * @returns A negative or positive value for distinct rows, or zero for duplicates.
 */
const compareRows = (left: SubtitleRow, right: SubtitleRow): number => {
  if (left.language !== right.language) {
    if (left.language === null) {
      return 1
    }
    if (right.language === null) {
      return -1
    }
    return left.language < right.language ? -1 : 1
  }
  if (left.subtitleType !== right.subtitleType) {
    return left.subtitleType === 'manual' ? -1 : 1
  }
  if (left.status !== right.status) {
    return left.status === 'candidate' ? -1 : 1
  }
  if (
    left.status === 'unavailable' &&
    right.status === 'unavailable' &&
    left.unavailableReason !== right.unavailableReason
  ) {
    return left.unavailableReason < right.unavailableReason ? -1 : 1
  }
  return 0
}

/**
 * Projects confirmed tracks to distinct, ordered public rows without changing selection order.
 *
 * @param groups - Both subtitle groups after the caller has verified list completeness.
 * @returns One row per distinct language, kind, download status and reason, or an empty array
 * if neither group contains a confirmed track.
 */
export const buildSubtitleList = (groups: {
  readonly manual: SubtitleGroup
  readonly automatic: SubtitleGroup
}): SubtitleRow[] => {
  const rows: SubtitleRow[] = []
  for (const group of [groups.manual, groups.automatic]) {
    for (const { language, subtitleType, download } of group.candidates) {
      rows.push({ language, subtitleType, ...download })
    }
  }
  rows.sort(compareRows)
  return rows.filter((row, index) => {
    const previous = rows[index - 1]
    return previous === undefined || compareRows(previous, row) !== 0
  })
}
