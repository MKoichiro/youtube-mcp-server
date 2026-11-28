// Hours are optional. Minutes and seconds range from 00 to 59, with exactly three digits for milliseconds.
const timestamp = /^(?:(\d+):)?([0-5]\d):([0-5]\d)\.(\d{3})$/u

/**
 * Converts a WebVTT timestamp to seconds.
 *
 * @param value - Timestamp string without cue settings or surrounding whitespace.
 * @returns Seconds, or null for invalid syntax or a millisecond value outside the safe integer range.
 */
export const parseWebVttTimestamp = (value: string): number | null => {
  const match = timestamp.exec(value)
  if (!match) {
    return null
  }
  const [, hours = '0', minutes, seconds, fraction] = match
  const milliseconds =
    ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + Number(fraction)
  const result = milliseconds / 1000
  return Number.isSafeInteger(milliseconds) && Math.round(result * 1000) === milliseconds
    ? result
    : null
}
