/**
 * A successful value of type T or a failure of type E with optional failure data.
 *
 * @remarks
 * Applications choose their own error representation through E.
 * Constructing a result performs no validation, throwing, or logging.
 *
 * Readonly properties restrict assignment in TypeScript.
 * The data and error values retain their identity and mutability at runtime.
 *
 * @typeParam T - Value returned on success.
 * @typeParam E - Error returned on failure.
 * @typeParam FailureData - Data that may accompany an error. Omit for failures without data.
 */
export type Result<T, E, FailureData = never> =
  | {
      readonly ok: true
      readonly data: T
    }
  | {
      readonly ok: false
      readonly error: E
      readonly data?: FailureData & (NonNullable<unknown> | null)
    }

/**
 * The failure returned for a particular error and data value.
 *
 * @typeParam E - The type of the original error.
 * @typeParam Data - A defined value makes data required. Undefined means no data property.
 */
export type Failure<E, Data = undefined> = Extract<Result<never, E, Data>, { ok: false }> &
  (undefined extends Data ? unknown : { readonly data: Data })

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
 * Wraps an error without a data property.
 *
 * @param error - The original failure value.
 * @param data - Omitted or undefined when there is no failure data.
 * @returns A failure containing the original error.
 */
export function failure<E>(error: E, data?: undefined): Failure<E>
/**
 * Wraps an error with optional data from the failed operation.
 *
 * @param error - The original failure value.
 * @param data - The value to attach. Undefined omits the data property.
 * @returns A failure containing the original error and any defined data.
 */
export function failure<E, Data>(error: E, data: Data): Failure<E, Data>
/**
 * Builds the failure object shared by both call forms.
 *
 * @param error - The original failure value, retained by reference.
 * @param data - Optional failure data. Undefined omits the data property.
 * @returns A failure containing the error and any defined data.
 */
export function failure<E, Data>(error: E, data?: Data) {
  if (data === undefined) {
    return { ok: false, error } as const
  }
  return { ok: false, error, data } as const
}
