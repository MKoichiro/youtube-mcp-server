import { formatMessage, type MessageParams } from '#lib/message'

/**
 * Definition of a single error category.
 *
 * @remarks
 * The caller supplies the log level type, Level.
 * Definitions can be used independently of Pino or the application's LOG_LEVELS.
 */
export type ErrorDefinition<Level extends string = string> = {
  readonly code: number
  readonly level: Level
  readonly message: string
  /**
   * Selects an alternative message template for this category.
   *
   * @param params - The supplied parameters, or an empty object if omitted.
   * @returns A template, or undefined to use the default message.
   */
  readonly selectMessage?: (params: MessageParams) => string | undefined
}

/** Message parameters and the original cause of a failure. */
export type AppErrorOptions = {
  /**
   * Named message parameters and additional diagnostic information.
   *
   * @remarks
   * The error retains the supplied object by reference.
   * Each error gets a new empty object when this option is omitted.
   */
  readonly params?: MessageParams

  /**
   * Original cause, which can be any value.
   *
   * @remarks
   * Omitting the key is distinct from explicitly passing `cause: undefined`.
   * The standard Error constructor receives these options directly.
   */
  readonly cause?: unknown
}

/**
 * Creates an AppError class for the application's error categories.
 *
 * @remarks
 * Call this once during application setup and share the returned class.
 * Each call creates a distinct class, so an instanceof check
 * can distinguish instances from different calls.
 *
 * Name is inferred from the keys of configs and Level from their level properties.
 * TypeScript therefore catches unknown error names.
 *
 * The class retains configs by reference. Treat the definitions as immutable.
 * Logging is the caller's responsibility.
 *
 * @param configs - Error numbers, log levels, and message templates keyed by failure name.
 * @returns An AppError class that uses the supplied definitions.
 */
export const createAppErrorClass = <Name extends string, Level extends string>(
  configs: Readonly<Record<Name, ErrorDefinition<Level>>>,
) => {
  return class AppError extends Error {
    override readonly name: Name
    readonly params: MessageParams

    /**
     * Creates an error from one registered definition.
     *
     * @param name - Key selecting the error code, level, and message template.
     * @param options - Optional interpolation parameters and original cause.
     * @throws Propagates exceptions raised when formatting message parameters.
     */
    constructor(name: Name, options: AppErrorOptions = {}) {
      const params = options.params ?? {}
      const definition = configs[name]
      const template = definition.selectMessage?.(params) ?? definition.message
      // Forward options so that Error preserves the presence or absence of cause.
      super(formatMessage(template, params), options)

      this.name = name
      this.params = params

      // Start the stack trace at the constructor's call site.
      Error.captureStackTrace(this, AppError)
    }

    /**
     * Public error number assigned to this category.
     *
     * @returns The code from the selected error definition.
     */
    get code(): number {
      return configs[this.name].code
    }

    /**
     * Recommended log level for this category.
     *
     * @remarks
     * Reading the level has no logging side effects.
     *
     * @returns The severity from the selected error definition.
     */
    get level(): Level {
      return configs[this.name].level
    }
  }
}
