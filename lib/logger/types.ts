import type { Level } from 'pino'

/**
 * A method that writes records at one log level.
 *
 * @param event - Event identifier for the record.
 * @param fields - Optional application fields for this event.
 * @returns No value.
 */
export type LogMethod<Fields> = (event: string, fields?: Fields) => void

/**
 * One method for each configured log level.
 *
 * @remarks
 * For example, a level union of debug and info provides those two methods.
 * Method names are derived from the level union.
 */
export type Logger<L extends Level, Fields> = {
  readonly [K in L]: LogMethod<Fields>
}

/**
 * One application record formatted for output.
 *
 * @remarks
 * Pino receives message as its msg field.
 * fields contains additional structured properties.
 *
 * The logger reserves event, source, and stack.
 * Its values take precedence over application fields with the same names.
 */
export type LogRecord = {
  readonly fields: Readonly<Record<string, unknown>>
  readonly message: string
}

/** Options read during destination initialization. */
export type LoggingOptions<L extends Level> = {
  /** Lowest severity level to write. */
  readonly level: L

  /** Fields included in every record, such as application name and version. */
  readonly base: Readonly<Record<string, unknown>>

  /**
   * Literal secret values to redact in JSON strings.
   *
   * @remarks
   * Empty strings are ignored.
   * Matching applies to string values in their original encoding and excludes keys.
   */
  readonly redactValues: readonly string[]

  /** Maximum bytes of pending data in the asynchronous destination. */
  readonly maxBufferBytes: number

  /** Maximum retry count for transient output failures. */
  readonly maxRetries: number
}

/**
 * Configuration for creating a logging facility.
 *
 * @remarks
 * The factory takes levels and formatRecord at construction.
 * It invokes readOptions on the first log call,
 * so importing the application module leaves the destination uninitialized.
 */
export type LoggingConfig<L extends Level, Fields> = {
  readonly levels: readonly L[]
  /**
   * Reads destination options on first use.
   * Infer L from levels alone to keep the method names tied to that list.
   *
   * @returns Validated options for the configured levels.
   */
  readonly readOptions: () => LoggingOptions<NoInfer<L>>
  /**
   * Builds one structured log record.
   *
   * @param event - Event identifier.
   * @param fields - Optional application fields supplied to the logger.
   * @returns Message and structured fields to write.
   */
  readonly formatRecord: (event: string, fields?: Fields) => LogRecord
}
