import type { SubtitleGroup, SubtitleGroups } from '#src/ytDlp/subtitles/collectSubtitleCandidates'

import type { SubtitleInventory } from './fetchSubtitleInventory.ts'

/** A missing dictionary, a final warning or an unclassified tag in a required list. */
export type SubtitleGroupProblem =
  | { readonly status: 'missing-list'; readonly subtitleType: keyof SubtitleGroups }
  | { readonly status: 'incomplete-list' }
  | { readonly status: 'unresolved-tags'; readonly subtitleType: keyof SubtitleGroups }

/** Conditions preventing both a complete list and a definitive no-match response. */
export type SubtitleListProblem = SubtitleGroupProblem | { readonly status: 'archive-processing' }

/** Both dictionaries after checking for missing data and unresolved tags. */
export type CompleteSubtitleGroups = {
  readonly manual: SubtitleGroup
  readonly automatic: SubtitleGroup
}

/**
 * Checks the information needed to compare all tracks of one kind at a given priority.
 *
 * @param inventory - Classified metadata and final warnings for this request.
 * @param subtitleType - Kind required at this priority.
 * @returns The complete group, possibly empty, or the first blocking condition in priority order.
 */
export const checkSubtitleGroup = (
  inventory: SubtitleInventory,
  subtitleType: keyof SubtitleGroups,
): { readonly status: 'complete'; readonly group: SubtitleGroup } | SubtitleGroupProblem => {
  const group = inventory.groups[subtitleType]
  if (group === undefined) {
    return { status: 'missing-list', subtitleType }
  }
  const { gaps } = inventory
  if (gaps === subtitleType || gaps === 'both' || gaps === 'unknown') {
    return { status: 'incomplete-list' }
  }
  if (group.unresolvedTags.length > 0) {
    return { status: 'unresolved-tags', subtitleType }
  }
  return { status: 'complete', group }
}

/**
 * Checks both kinds in uploader-first order before exposing a list or declaring it empty.
 *
 * @param inventory - Classified metadata after stream validation.
 * @returns Both complete groups for a nonempty list, a confirmed empty list, or the
 * blocking condition. Only an empty, complete post-live list indicates archive processing.
 */
export const checkSubtitleList = (
  inventory: SubtitleInventory,
):
  | { readonly status: 'complete'; readonly groups: CompleteSubtitleGroups }
  | { readonly status: 'no-subtitles' }
  | SubtitleListProblem => {
  const manual = checkSubtitleGroup(inventory, 'manual')
  if (manual.status !== 'complete') {
    return manual
  }
  const automatic = checkSubtitleGroup(inventory, 'automatic')
  if (automatic.status !== 'complete') {
    return automatic
  }
  if (manual.group.candidates.length === 0 && automatic.group.candidates.length === 0) {
    return {
      status: inventory.info.live_status === 'post_live' ? 'archive-processing' : 'no-subtitles',
    }
  }
  return { status: 'complete', groups: { manual: manual.group, automatic: automatic.group } }
}
