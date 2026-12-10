import { z } from 'zod'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'

/**
 * Reads the HTTP status and the response body that the SDK puts on an HTTP failure.
 *
 * @remarks
 * The SDK does not export its error classes, so any value with a numeric status is treated as an
 * HTTP failure. A body that is not a string is read as an empty body.
 *
 * @example
 * ```ts
 * httpFailureSchema.parse({ status: 403, body: '{"error":{"code":403,"status":"PERMISSION_DENIED"}}' })
 * ```
 */
const httpFailureSchema = z.object({ status: z.number(), body: z.string().catch('') })

/**
 * Validates one error object of a Google API error body and keeps its details.
 *
 * @remarks
 * Missing or malformed details are read as an empty list.
 *
 * @example
 * ```ts
 * errorEnvelopeSchema.parse({ error: { code: 400, status: 'INVALID_ARGUMENT', details: [] } })
 * ```
 */
const errorEnvelopeSchema = z.object({
  error: z.object({ details: z.array(z.unknown()).catch([]) }),
})

/**
 * Accepts the array body that the Interactions API returned in PoC-1 and the single-object body
 * that other Google APIs return, and gives a list in both cases.
 *
 * @example
 * ```ts
 * errorBodySchema.parse([{ error: { code: 400, details: [] } }])
 * ```
 */
const errorBodySchema = z.union([
  z.array(errorEnvelopeSchema),
  errorEnvelopeSchema.transform((envelope) => [envelope]),
])

/**
 * Extracts the reason of a Google ErrorInfo detail.
 *
 * @remarks
 * The domain is not checked, because the domain that Gemini uses for its own reasons, such as
 * FREE_TIER_VERIFICATION_REQUIRED, has not been observed.
 *
 * @example
 * ```ts
 * errorInfoSchema.parse({ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' })
 * ```
 */
const errorInfoSchema = z.object({
  '@type': z.literal('type.googleapis.com/google.rpc.ErrorInfo'),
  reason: z.string(),
})

/** Reasons that mark an HTTP 400 as an invalid key. PoC-1 received API_KEY_INVALID. */
const INVALID_KEY_REASONS = ['API_KEY_INVALID']

/**
 * Reasons that mark an HTTP 403 as a billing or account verification problem rather than a denied
 * key. The Gemini documentation names FREE_TIER_VERIFICATION_REQUIRED, and Google's common reasons
 * include BILLING_DISABLED. Every other HTTP 403, such as a key reported as leaked, is an
 * authentication error.
 */
const BILLING_REASONS = ['FREE_TIER_VERIFICATION_REQUIRED', 'BILLING_DISABLED']

/**
 * Collects the ErrorInfo reasons of an error body.
 *
 * @param body - Response body as the SDK kept it. It may be empty, HTML, or JSON of another shape.
 * @returns The reasons found, or an empty set when the body is not JSON or has none.
 * @throws Propagates unexpected parsing exceptions other than a SyntaxError.
 */
const collectReasons = (body: string): ReadonlySet<string> => {
  const reasons = new Set<string>()
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch (cause) {
    if (cause instanceof SyntaxError) {
      return reasons
    }
    throw cause
  }

  const envelopes = errorBodySchema.safeParse(value)
  if (!envelopes.success) {
    return reasons
  }
  for (const { error } of envelopes.data) {
    for (const detail of error.details) {
      const info = errorInfoSchema.safeParse(detail)
      if (info.success) {
        reasons.add(info.data.reason)
      }
    }
  }
  return reasons
}

/**
 * Tells whether the body has any of the given reasons.
 *
 * @param body - Response body as the SDK kept it.
 * @param candidates - Reasons to look for.
 * @returns True when at least one candidate is among the body's ErrorInfo reasons.
 */
const hasAnyReason = (body: string, candidates: readonly string[]): boolean => {
  const reasons = collectReasons(body)
  return candidates.some((reason) => reasons.has(reason))
}

/**
 * Classifies an HTTP failure by its status and, for HTTP 400 and 403, by its reasons.
 *
 * @param status - HTTP status of the failed response.
 * @param body - Response body as the SDK kept it.
 * @param cause - The SDK error, kept as the cause of the returned error.
 * @returns Error 3402, 3403, or 3404 for the statuses and reasons they cover, and error 3409 for
 * every other status.
 */
const classifyHttpFailure = (status: number, body: string, cause: unknown): AppError => {
  switch (status) {
    case 400:
      return hasAnyReason(body, INVALID_KEY_REASONS)
        ? new AppError(EN.GEMINI_AUTH_ERROR, { cause })
        : new AppError(EN.GEMINI_API_ERROR, { cause })
    case 401:
      return new AppError(EN.GEMINI_AUTH_ERROR, { cause })
    case 402:
      return new AppError(EN.GEMINI_QUOTA_EXCEEDED, { cause })
    case 403:
      return hasAnyReason(body, BILLING_REASONS)
        ? new AppError(EN.GEMINI_QUOTA_EXCEEDED, { cause })
        : new AppError(EN.GEMINI_AUTH_ERROR, { cause })
    case 429:
      return new AppError(EN.GEMINI_RATE_LIMITED, { cause })
    default:
      return new AppError(EN.GEMINI_API_ERROR, { cause })
  }
}

/**
 * Classifies an error that interactions.create threw for one analysis request.
 *
 * @remarks
 * The order follows detailed design section 6. An aborted signal comes first, because the SDK
 * reports an abort as an APIConnectionError and keeps the abort reason deep in its cause chain. An
 * error with a numeric status is an HTTP failure. The Interactions API keeps the reason only in the
 * body string, not in the error field that the SDK parses, so the body is read here. A SyntaxError
 * means that the SDK could not parse a response body. Any other error, including the
 * APIConnectionError of a failed connection, is a network error. The mapping of HTTP statuses and
 * reasons is provisional until PoC-2.
 *
 * The SDK error is kept as the cause. It can hold the response body, but logs record only the
 * names and codes along a cause chain.
 *
 * @param error - The value that interactions.create rejected with.
 * @param signal - The abort signal passed to that request.
 * @returns The analysis error with error as its cause: 3402 to 3404 or 3409 for an HTTP failure,
 * 3410 for an unparsable response body, and 3408 otherwise.
 * @throws signal.reason when the signal has aborted, without classifying the error.
 */
export const classifyGeminiError = (error: unknown, signal: AbortSignal): AppError => {
  signal.throwIfAborted()

  const httpFailure = httpFailureSchema.safeParse(error)
  if (httpFailure.success) {
    return classifyHttpFailure(httpFailure.data.status, httpFailure.data.body, error)
  }
  if (error instanceof SyntaxError) {
    return new AppError(EN.GEMINI_RESPONSE_INVALID, { cause: error })
  }
  return new AppError(EN.GEMINI_NETWORK_ERROR, { cause: error })
}
