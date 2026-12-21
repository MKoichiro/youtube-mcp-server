import {
  checkSubtitleGroup,
  checkSubtitleList,
  type CompleteSubtitleGroups,
  type SubtitleListProblem,
} from '#src/tools/videoSubtitles/checkSubtitleList'
import type { SubtitleInventory } from '#src/tools/videoSubtitles/fetchSubtitleInventory'
import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'

import { matchSubtitleLanguage } from './matchSubtitleLanguage.ts'
import type { SubtitlePreferences } from './schema/subtitlePreferencesSchema.ts'

/** Outcome of choosing a priority before audio lookup, tie breaking or download. */
export type SubtitleSelection =
  | {
      readonly status: 'candidates'
      readonly candidates: readonly SubtitleCandidate[]
      /** Pass null to rank known languages equally, including for an explicit preference. */
      readonly audioLanguage: string | null
    }
  | { readonly status: 'needs-audio-language'; readonly candidates: readonly SubtitleCandidate[] }
  | { readonly status: 'no-match'; readonly groups: CompleteSubtitleGroups }
  | { readonly status: 'no-subtitles' }
  | SubtitleListProblem

/**
 * Finds the first fully known priority containing downloadable tracks, without I/O.
 *
 * @remarks
 * Within one priority, keep source order for selectSubtitleCandidate. Only an unrestricted
 * language search can use the default audio language. A no-match response requires both
 * complete groups, including unavailable tracks and kinds outside the preferences.
 *
 * @param inventory - Classified subtitle metadata after stream validation.
 * @param preferences - Validated initial request preferences in canonical order.
 * @param knownAudioLanguage - Default audio language, null if confirmed absent, or omitted
 * if it has not been queried.
 * @param checkDeadline - Optional cancellation and deadline check during synchronous selection.
 * @returns The highest-priority candidates and any need for an audio lookup, a complete
 * no-match or empty result, or the first condition preventing a decision.
 * @throws Propagates cancellation and deadline exceptions from checkDeadline.
 */
export const decideSubtitleSelection = (
  inventory: SubtitleInventory,
  preferences: SubtitlePreferences,
  knownAudioLanguage?: string | null,
  checkDeadline?: () => void,
): SubtitleSelection => {
  const { languages, subtitleType } = preferences
  const kinds = subtitleType === undefined ? (['manual', 'automatic'] as const) : [subtitleType]

  // An omitted language list is one unrestricted priority for each permitted kind.
  for (const requested of languages ?? [undefined]) {
    for (const kind of kinds) {
      checkDeadline?.()
      const checked = checkSubtitleGroup(inventory, kind)
      if (checked.status !== 'complete') {
        return checked
      }

      const candidates = checked.group.candidates.filter(({ download, language }) => {
        checkDeadline?.()
        return (
          download.status === 'candidate' &&
          (requested === undefined || matchSubtitleLanguage(requested, language))
        )
      })
      if (candidates.length === 0) {
        continue
      }
      if (requested !== undefined) {
        return { status: 'candidates', candidates, audioLanguage: null }
      }

      if (knownAudioLanguage === undefined) {
        const known = new Set(candidates.map(({ language }) => language))
        known.delete(null)
        if (known.size > 1) {
          return { status: 'needs-audio-language', candidates }
        }
      }
      return { status: 'candidates', candidates, audioLanguage: knownAudioLanguage ?? null }
    }
  }

  const list = checkSubtitleList(inventory)
  return list.status === 'complete' ? { status: 'no-match', groups: list.groups } : list
}
