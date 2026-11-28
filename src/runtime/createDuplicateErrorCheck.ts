/**
 * Creates a predicate for detecting repeated notifications of the same Error.
 *
 * @remarks
 * Use it to log an error reported by both the transport and server only once.
 * Non-Error values are always treated as new.
 * A WeakSet tracks errors without extending their lifetimes.
 *
 * @returns A predicate returning true for a previously seen Error and false for all other inputs.
 */
export const createDuplicateErrorCheck = (): ((cause: unknown) => boolean) => {
  const handledErrors = new WeakSet<Error>()

  return (cause) => {
    if (!(cause instanceof Error)) {
      return false
    }
    if (handledErrors.has(cause)) {
      return true
    }
    handledErrors.add(cause)
    return false
  }
}
