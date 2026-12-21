/** Subtitle lists affected by a final yt-dlp warning, independently of the returned dictionaries. */
export type SubtitleGaps = 'none' | 'manual' | 'automatic' | 'both' | 'unknown'

const FINAL_WARNING = 'There are missing subtitles languages'
const MANUAL_DETAIL = 'Subtitles for these languages are missing'
const AUTOMATIC_DETAIL = /Automatic captions for [1-9]\d* languages? (?:are|is) missing\b/u

/**
 * Identifies languages still missing after yt-dlp has tried its available clients.
 *
 * @remarks
 * A warning about an individual client requiring a PO Token does not establish a gap.
 * Only inspect the final warning and its own details, never neighboring diagnostics.
 *
 * @param stderr - Diagnostic output of a successful subtitle list command.
 * @returns The affected subtitle kind, both kinds, none without a final warning, or unknown
 * when a final warning does not identify an affected kind.
 */
export const detectSubtitleGaps = (stderr: string): SubtitleGaps => {
  let missingManual = false
  let missingAutomatic = false
  const lines = stderr.split(/\r\n?|\n/u)
  for (const [index, line] of lines.entries()) {
    const start = line.indexOf(FINAL_WARNING)
    if (start === -1) {
      continue
    }

    // The pinned release joins the details with spaces. Also accept them on continuation lines.
    let warning = line.slice(start)
    for (let next = index + 1; next < lines.length; next++) {
      const detail = lines[next]?.trimStart()
      if (!detail?.startsWith(MANUAL_DETAIL) && !detail?.startsWith('Automatic captions for ')) {
        break
      }
      warning += ' ' + detail
    }

    const manual = warning.includes(MANUAL_DETAIL)
    const automatic = AUTOMATIC_DETAIL.test(warning)
    if (!manual && !automatic) {
      return 'unknown'
    }
    missingManual ||= manual
    missingAutomatic ||= automatic
  }
  if (missingManual) {
    return missingAutomatic ? 'both' : 'manual'
  }
  return missingAutomatic ? 'automatic' : 'none'
}
