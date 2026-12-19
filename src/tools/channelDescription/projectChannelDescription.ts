import { truncateText } from '#lib/text/truncateText'

/**
 * The two description keys are published together or omitted together.
 *
 * @inline
 */
type ChannelDescription =
  | { description?: never; descriptionTruncated?: never }
  | { description: string | null; descriptionTruncated: boolean }

/**
 * Applies the same limit independently to each channel or subscription description.
 *
 * @param description - Original text, null or undefined when unavailable.
 * @param maxChars - Zero omits both keys, minus one keeps full text, positive values count graphemes.
 * @returns Both display fields or an empty object. Missing text is null and never truncated.
 */
export const projectChannelDescription = (
  description: string | null | undefined,
  maxChars: number,
): ChannelDescription => {
  if (maxChars === 0) {
    return {}
  }
  if (description == null || maxChars === -1) {
    return { description: description ?? null, descriptionTruncated: false }
  }
  const { text, truncated } = truncateText(description, maxChars)
  return { description: text, descriptionTruncated: truncated }
}
