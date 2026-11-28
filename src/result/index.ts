import { failure as createFailure, type Result as GenericResult } from '#lib/result/index'
import { AppError, type AppErrorArgs } from '#src/errors/index'

export { success } from '#lib/result/index'

/** An application result whose failure branch contains an AppError. */
export type Result<T> = GenericResult<T, AppError>

/**
 * Creates an AppError from a failure name and wraps it in a failure result.
 *
 * @remarks
 * The library-level failure helper wraps an existing error.
 * This application helper accepts an error name and constructs the error.
 *
 * Its arguments follow the AppError constructor's category-specific parameter rules.
 * The stack starts at the call site of failure.
 * It excludes the AppError constructor and this helper.
 *
 * @param args - Error name and options for that category.
 * @returns A failure result containing a new AppError.
 * @throws Propagates exceptions from constructing AppError or capturing the stack.
 */
export const failure = (
  ...args: AppErrorArgs
): { readonly ok: false; readonly error: AppError } => {
  const error = new AppError(...args)

  Error.captureStackTrace(error, failure)

  return createFailure(error)
}
