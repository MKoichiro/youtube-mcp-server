import { decodeHTML } from 'entities/decode'

// WebVTT cue text tags whose nesting is tracked.
// c indicates a class, and i, b, and u indicate italic, bold, and underline.
// ruby groups an annotation, rt contains its reading, v identifies a speaker, and lang identifies a language.
const spanNames = new Set(['c', 'i', 'b', 'u', 'ruby', 'rt', 'v', 'lang'])

/**
 * Collapse ASCII whitespace in speaker names while preserving cue text and non-breaking spaces.
 *
 * @param annotation - Raw annotation from a voice span.
 * @returns The decoded speaker name with surrounding and repeated ASCII whitespace removed.
 */
const readVoiceName = (annotation: string): string =>
  decodeHTML(annotation)
    .replace(/[\t\n\f\r ]+/gu, ' ')
    .replace(/^ | $/gu, '')

/**
 * Converts one WebVTT cue's payload into transcript text.
 *
 * @param rawText - Cue payload extracted by parseWebVttCues with LF line endings.
 * @returns Text including speaker names and ruby annotations, with visual styling and inline timestamps removed.
 */
export const formatWebVttCueText = (rawText: string): string => {
  const openSpans: string[] = []
  const output: string[] = []

  /**
   * Closes the innermost span and appends the closing parenthesis of a ruby reading.
   *
   * @returns No value.
   */
  const closeSpan = (): void => {
    if (openSpans.pop() === 'rt') {
      output.push('）')
    }
  }

  let position = 0
  while (position < rawText.length) {
    // Recognize tags in the source before decoding character references once in text nodes.
    const opening = rawText.indexOf('<', position)
    if (opening < 0) {
      output.push(decodeHTML(rawText.slice(position)))
      break
    }
    if (position < opening) {
      output.push(decodeHTML(rawText.slice(position, opening)))
    }

    // If the closing angle bracket is missing, WebVTT ends the tag at the end of the cue.
    const closing = rawText.indexOf('>', opening + 1)
    const end = closing < 0 ? rawText.length : closing
    const tag = rawText.slice(opening + 1, end)
    position = end + 1

    if (tag.startsWith('/')) {
      const name = tag.slice(1)
      // Closing ruby with an open reading implicitly closes both elements.
      if (name === 'ruby' && openSpans.at(-1) === 'rt') {
        closeSpan()
      }
      if (openSpans.at(-1) === name) {
        closeSpan()
      }
      continue
    }

    // A tag name may be followed by dot-separated classes and a whitespace-delimited annotation.
    const name = /^[^.\t\n\f ]+/u.exec(tag)?.[0] ?? ''
    // Skip timestamps and unknown tags. Treat rt as a reading only directly inside ruby.
    if (!spanNames.has(name) || (name === 'rt' && openSpans.at(-1) !== 'ruby')) {
      continue
    }
    openSpans.push(name)
    if (name === 'rt') {
      output.push('（')
    } else if (name === 'v') {
      const separator = tag.search(/[\t\n\f ]/u)
      const voice = separator < 0 ? '' : readVoiceName(tag.slice(separator + 1))
      if (voice !== '') {
        output.push(voice, ': ')
      }
    }
  }

  // Use the same parenthesized format for any reading still open at the end of the cue.
  while (openSpans.length > 0) {
    closeSpan()
  }
  return output.join('')
}
