import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure } from '#src/result/index'

import type { SubtitleListProblem } from './checkSubtitleList.ts'

/**
 * Converts a blocking list condition to the same public failure for both subtitle tools.
 *
 * @param problem - First problem in the order required by the request.
 * @returns An application failure without partial rows or command diagnostics.
 */
export const subtitleListFailure = (problem: SubtitleListProblem) => {
  switch (problem.status) {
    case 'archive-processing':
      return failure(EN.TRANSCRIPT_ARCHIVE_PROCESSING)
    case 'missing-list':
      return failure(EN.TRANSCRIPT_LIST_MISSING, { params: { subtitleType: problem.subtitleType } })
    case 'incomplete-list':
      return failure(EN.TRANSCRIPT_LIST_INCOMPLETE)
    case 'unresolved-tags':
      return failure(EN.TRANSCRIPT_CANDIDATES_UNRESOLVED, {
        params: { subtitleType: problem.subtitleType },
      })
  }
}
