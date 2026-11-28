import type { ZodError } from 'zod'

/**
 * Formats a validation path relative to the displayed root, $.
 *
 * @remarks
 * Each element is converted with String and joined with dots after the root.
 * Array indexes appear as `$.0.width` using the same notation as object properties.
 * An empty path points to the entire value and is displayed as `$`.
 *
 * Dots and other characters in property names retain their original spelling.
 * The result is intended for display and cannot be relied on as a JSONPath expression.
 * The input path is preserved.
 *
 * @param path - Location relative to the validated value. An empty array denotes that value itself.
 * @returns A display path starting at the root, $.
 *
 * @example
 * ```ts
 * formatIssuePath([])
 * // => '$'
 *
 * formatIssuePath([0, 'width'])
 * // => '$.0.width'
 *
 * formatIssuePath(['items', 0, 'snippet'])
 * // => '$.items.0.snippet'
 * ```
 */
export const formatIssuePath = (path: readonly PropertyKey[]): string => {
  if (path.length === 0) {
    return '$'
  }

  return '$.' + path.map(String).join('.')
}

/**
 * Converts Zod validation issues to individual display paths and messages.
 *
 * @remarks
 * Every issue is included in the original order.
 * Multiple issues at the same path remain separate entries.
 *
 * Each issue.path is formatted relative to $, and issue.message is preserved.
 * The caller receives one message for each issue.
 * The returned array and entries are newly allocated.
 *
 * The formatting is independent of YouTube path and error conventions.
 * For a validation error from parseVideosResponse, $ denotes the entire API response.
 *
 * @param error - Zod validation error returned by an unsuccessful safeParse.
 * @param basePath - Path to prepend when validating part of a larger value. Defaults to its root.
 * @returns One path and message per validation issue.
 */
export const formatValidationIssues = (
  error: ZodError,
  basePath: readonly PropertyKey[] = [],
): { path: string; message: string }[] => {
  return error.issues.map(({ path, message }) => ({
    path: formatIssuePath([...basePath, ...path]),
    message,
  }))
}
