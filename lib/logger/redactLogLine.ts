/**
 * Redacts configured secrets in the string values of a JSON log record.
 *
 * @remarks
 * Parsing JSON before replacement handles quotes and backslashes in secrets.
 * Object keys and non-string values are preserved.
 * The original error and params objects remain untouched.
 * Conversion exceptions propagate to the caller.
 *
 * @param line - One JSON log record produced by Pino.
 * @param redactValues - Secrets to redact, with empty strings already removed.
 * @returns The redacted JSON followed by a newline.
 * An empty secret list returns the input unchanged.
 * @throws A SyntaxError if redaction is requested and the input is invalid JSON.
 */
export const redactLogLine = (line: string, redactValues: readonly string[]): string => {
  if (redactValues.length === 0) {
    return line
  }

  return (
    JSON.stringify(JSON.parse(line), (_key, value: unknown) =>
      typeof value === 'string'
        ? redactValues.reduce((text, secret) => text.replaceAll(secret, '[Redacted]'), value)
        : value,
    ) + '\n'
  )
}
