import { createAppErrorClass } from '#lib/errors/createAppErrorClass'

import { errorConfigs, type ErrorName, type ErrorParams } from './errorConfigs.ts'

export { ERROR_NAMES } from './errorConfigs.ts'
export type { ErrorName, ErrorParams } from './errorConfigs.ts'

/**
 * Construction options for the specified error category.
 *
 * @remarks
 * Categories whose ErrorParams type includes undefined allow params to be omitted.
 * For categories typed only as undefined, Exclude yields never,
 * so the caller cannot supply params.
 */
export type AppErrorOptions<Name extends ErrorName = ErrorName> = {
  [Key in Name]: {
    readonly cause?: unknown
  } & (undefined extends ErrorParams[Key]
    ? { readonly params?: Exclude<ErrorParams[Key], undefined> }
    : { readonly params: ErrorParams[Key] })
}[Name]

/**
 * A category name paired with its matching construction options.
 *
 * @remarks
 * Each category contributes one possible argument tuple.
 * Categories requiring params also require the second argument, options.
 * Optional options accept an explicit undefined as well as omission.
 *
 * Keeping the name and options together in a tuple
 * prevents callers from passing another category's params.
 */
export type AppErrorArgs = {
  [Name in ErrorName]: undefined extends ErrorParams[Name]
    ? [name: Name, options?: AppErrorOptions<Name> | undefined]
    : [name: Name, options: AppErrorOptions<Name>]
}[ErrorName]

// Create the runtime class once and keep this binding private.
const AppErrorClass = createAppErrorClass(errorConfigs)

/** An instance of the application's error class. */
export type AppError = InstanceType<typeof AppErrorClass>

/**
 * Error class shared throughout the application.
 *
 * @remarks
 * Its public constructor type narrows the arguments accepted by the runtime class.
 * Assignment to the explicit type lets TypeScript verify
 * that AppErrorClass accepts every permitted argument tuple.
 *
 * Importing this value gives all modules the same constructor for instanceof checks.
 */
export const AppError: new (...args: AppErrorArgs) => AppError = AppErrorClass
