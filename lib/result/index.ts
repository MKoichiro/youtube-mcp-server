/**
 * A successful value of type T or a failure of type E.
 *
 * @remarks
 * Applications choose their own error representation through E.
 * Constructing a result performs no validation, throwing, or logging.
 *
 * Readonly properties restrict assignment in TypeScript.
 * The data and error values retain their identity and mutability at runtime.
 */
export type Result<T, E> =
  | {
      readonly ok: true
      readonly data: T
    }
  | {
      readonly ok: false
      readonly error: E
    }

/**
 * Wraps a value in a success result.
 *
 * @param data - The success value. Objects are retained by reference.
 * @returns A result whose ok property is true.
 */
export const success = <T>(data: T): { readonly ok: true; readonly data: T } => ({
  ok: true,
  data,
})

/**
 * Wraps a failure value in an error result.
 *
 * @remarks
 * The caller constructs the failure value.
 * Values of any type are accepted, and an Error retains its original stack.
 *
 * @param error - The failure value, retained by reference.
 * @returns A result whose ok property is false.
 */
export const failure = <E>(error: E): { readonly ok: false; readonly error: E } => ({
  ok: false,
  error,
})
