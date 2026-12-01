import {
  type Failure,
  failure as createFailure,
  type Result as GenericResult,
} from '#lib/result/index'
import { AppError, type AppErrorArgs } from '#src/errors/index'

export { success } from '#lib/result/index'

/**
 * An application result whose failure branch contains an AppError.
 *
 * @typeParam T - Value returned on success.
 * @typeParam FailureData - Data that may accompany an AppError. Omit for failures without data.
 */
export type Result<T, FailureData = never> = GenericResult<T, AppError, FailureData>

/**
 * Attaches failure data to an existing application error.
 *
 * @param error - The original AppError, including its stack and cause.
 * @param data - The value to attach. Undefined omits the data property.
 * @returns A failure containing the original error and any defined data.
 */
export function failure<Data>(error: AppError, data: Data): Failure<AppError, Data>
/**
 * Creates an AppError at the detection site.
 *
 * @param args - Error name and options. The name determines which options are required.
 * @returns A failure containing the new AppError without a data property.
 * @throws Propagates exceptions from constructing AppError or capturing the stack.
 */
export function failure(...args: AppErrorArgs): Failure<AppError>
/**
 * Creates or forwards an application failure.
 *
 * @param args - An error name and its options, or an existing AppError and its data.
 * @returns A failure containing the error and any defined data.
 */
export function failure<Data>(...args: AppErrorArgs | [error: AppError, data: Data]) {
  if (typeof args[0] !== 'string') {
    return createFailure(args[0], args[1])
  }

  const error = new AppError(...args)
  Error.captureStackTrace(error, failure)
  return createFailure(error)
}
