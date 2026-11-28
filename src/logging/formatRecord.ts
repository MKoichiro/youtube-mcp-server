import { summarizeCause } from '#lib/logger/summarizeCause'
import type { LogRecord } from '#lib/logger/types'
import { formatMessage, type MessageParams } from '#lib/message'
import type { AppError } from '#src/errors/index'

/** Identifies one tool invocation. */
export type LogContext = {
  readonly logContextId: string
  readonly toolName: string
}

/** Application fields accepted for a single log record. */
export type LogFields = {
  /**
   * Explicit completion status, independent of the presence of an error.
   *
   * @remarks
   * Cancelled means processing ended after a cancellation was observed.
   * A cancellation reason and AppError are optional.
   */
  readonly outcome?: 'success' | 'failure' | 'cancelled'

  /** Elapsed milliseconds. Negative finite values become zero, and nonfinite values are omitted. */
  readonly durationMs?: number

  /** Diagnostic identifier selected at the call site, such as a shutdown reason. */
  readonly reason?: string

  /** Exit code selected by the application lifecycle and recorded here as metadata. */
  readonly exitCode?: number

  /**
   * Template for the msg field.
   *
   * @remarks
   * When provided, it is interpolated after the parameter values have been resolved.
   * Defaults to error.message or, in the absence of an error, the event name.
   * A previously constructed error.message is used verbatim.
   */
  readonly message?: string

  /**
   * Values interpolated in the message and recorded under variables.
   *
   * @remarks
   * Explicit values replace AppError.params in their entirety.
   * Defaults to AppError.params when omitted.
   * Supply values suitable for publication. The original object is preserved.
   */
  readonly params?: MessageParams

  /**
   * Application error to include in diagnostics.
   *
   * @remarks
   * The record includes its name, code, message, and stack.
   * An own cause property is summarized under externalCause.
   * The cause's message, stack, and extra attributes are excluded.
   *
   * The invoked logger method determines severity independently of this error's level.
   */
  readonly error?: AppError
}

/**
 * Converts application input into one record for the logging facility.
 *
 * @remarks
 * Select fields explicitly to control what appears in the log.
 * The logging facility adds the event, source, and top-level stack.
 *
 * @param event - Event identifier, also used as the message when message and error are absent.
 * @param fields - Application fields to record. Defaults to an empty object.
 * @param context - Optional context identifying the tool invocation.
 * @returns A message and structured fields for one record.
 * @throws Propagates exceptions from message interpolation or reading error properties.
 */
export const formatRecord = (
  event: string,
  fields: LogFields = {},
  context?: LogContext,
): LogRecord => {
  const appError = fields.error
  const variables = fields.params ?? appError?.params

  const message =
    fields.message === undefined
      ? (appError?.message ?? formatMessage(event, variables))
      : formatMessage(fields.message, variables)

  return {
    message,
    fields: {
      logContextId: context?.logContextId,
      toolName: context?.toolName,
      outcome: fields.outcome,
      durationMs:
        typeof fields.durationMs === 'number' && Number.isFinite(fields.durationMs)
          ? Math.max(0, fields.durationMs)
          : undefined,
      reason: fields.reason,
      exitCode: fields.exitCode,
      error:
        appError === undefined
          ? undefined
          : {
              name: appError.name,
              code: appError.code,
              message: appError.message,

              // Keep the origin of the error separate from the location where it was logged.
              stack: appError.stack,

              // Distinguish an omitted cause from an explicit undefined.
              externalCause: Object.hasOwn(appError, 'cause')
                ? summarizeCause(appError.cause)
                : undefined,
            },
      variables,
    },
  }
}
