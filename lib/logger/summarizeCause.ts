/**
 * Summarizes a cause chain for logging using only names, codes, and value types.
 *
 * @remarks
 * For an `Error`, read its name, a string or numeric code, and its own cause property.
 * Unsupported codes and absent causes are undefined and disappear during JSON serialization.
 * Other values use `typeof` in valueType, with a distinct string value for null.
 * Revisiting an error ends the chain with `circular: true`.
 * The original values are preserved. Messages, stacks, and other attributes are skipped.
 *
 * @param cause - Any value to summarize, including an Error, null, or undefined.
 * @returns An error summary and nested cause, a value type, or a circular reference marker.
 * @throws Propagates exceptions raised while accessing cause object properties.
 */
export const summarizeCause = (cause: unknown): Record<string, unknown> => {
  const seen = new Set<Error>()

  /**
   * Summarizes one cause and its descendants using the shared set of visited errors.
   *
   * @param value - The current cause.
   * @returns A summary that ends at a non-Error value or a previously visited Error.
   * @throws Propagates exceptions from reading properties of the error.
   */
  const visit = (value: unknown): Record<string, unknown> => {
    if (!(value instanceof Error)) {
      return { valueType: value === null ? 'null' : typeof value }
    }
    if (seen.has(value)) {
      return { circular: true }
    }
    seen.add(value)

    const code: unknown = 'code' in value ? value.code : undefined
    return {
      name: value.name,
      code: typeof code === 'string' || typeof code === 'number' ? code : undefined,
      cause: Object.hasOwn(value, 'cause') ? visit(value.cause) : undefined,
    }
  }

  return visit(cause)
}
