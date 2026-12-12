import type { ServerResponse } from 'node:http'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { summarizeCause } from '#lib/logger/summarizeCause'
import { AppError, type ErrorName } from '#src/errors/index'
import { buildAnalysisRequest } from '#src/gemini/buildAnalysisRequest'
import { classifyGeminiError } from '#src/gemini/classifyGeminiError'
import { createGeminiClient } from '#src/gemini/createGeminiClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { classifyGeminiErrorSuite } from '#test/cases/integration/gemini/classifyGeminiError'
import {
  createGeminiHttpServer,
  type GeminiHttpServer,
  respondJson,
} from '#test/fixtures/geminiHttpServer'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/logging/index', () => ({ logger: { warn: vi.fn() } }))

const cases = classifyGeminiErrorSuite.cases
const fixtures: GeminiHttpServer[] = []
const API_KEY = 'test-gemini-key'
const params = buildAnalysisRequest({
  videoId: YTF.VIDEO_ID.DEFAULT,
  range: { startSeconds: 0, endSeconds: 900 },
  question: 'When does the architecture diagram appear?',
  model: 'gemini-3.5-flash-lite',
})

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.close()))
})

/**
 * Builds a Google API error object with an optional ErrorInfo reason.
 *
 * @param code - HTTP status repeated in the body.
 * @param status - Google status name, such as PERMISSION_DENIED.
 * @param reason - ErrorInfo reason. Omit for an error without details.
 * @returns The value of the error key in a Google API error body.
 */
const googleError = (code: number, status: string, reason?: string) => ({
  code,
  message: 'The request failed.',
  status,
  ...(reason === undefined
    ? {}
    : {
        details: [
          {
            '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
            reason,
            domain: 'googleapis.com',
          },
        ],
      }),
})

/**
 * Writes a raw response with the given status, content type, and body.
 *
 * @param status - HTTP status code.
 * @param contentType - Content-Type header value, or undefined to send none.
 * @param body - Response body text.
 * @returns A handler that ends the response with these values.
 */
const respondText =
  (status: number, contentType: string | undefined, body: string) =>
  (response: ServerResponse): void => {
    response.writeHead(status, contentType === undefined ? {} : { 'content-type': contentType })
    response.end(body)
  }

/**
 * Sends one analysis request to a local server and returns the value the SDK rejects with.
 *
 * @param respond - Writes the server's response, or leaves the request open.
 * @param signal - Signal passed to interactions.create.
 * @returns The rejection value of interactions.create.
 * @throws If interactions.create resolves.
 */
const captureSdkError = async (
  respond: (response: ServerResponse) => void,
  signal: AbortSignal = new AbortController().signal,
): Promise<unknown> => {
  const server = await createGeminiHttpServer((_request, response) => {
    respond(response)
  })
  fixtures.push(server)
  try {
    await createGeminiClient(API_KEY, server.baseUrl).interactions.create(params, {
      maxRetries: 0,
      signal,
    })
  } catch (error) {
    return error
  }
  throw new Error('Expected interactions.create to reject.')
}

/**
 * Checks the name, code, parameters, and cause of a classified error.
 *
 * @param error - Error returned by classifyGeminiError.
 * @param name - Expected error name.
 * @param code - Expected error code.
 * @param cause - The SDK error that was classified.
 * @returns No value.
 */
const expectAnalysisError = (error: AppError, name: ErrorName, code: number, cause: unknown) => {
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(name)
  expect(error.code).toBe(code)
  expect(error.params).toStrictEqual({})
  expect(error.cause).toBe(cause)
}

describe('classifyGeminiError with errors from the Gemini SDK', () => {
  it.each(
    caseRows(cases.httpFailure, {
      unauthenticated: {
        respond: (response: ServerResponse) => {
          respondJson(response, 401, { error: googleError(401, 'UNAUTHENTICATED') })
        },
        name: 'GEMINI_AUTH_ERROR',
        code: 3402,
      },
      invalidKeyInArray: {
        respond: (response: ServerResponse) => {
          respondJson(response, 400, [
            { error: googleError(400, 'INVALID_ARGUMENT', 'API_KEY_INVALID') },
          ])
        },
        name: 'GEMINI_AUTH_ERROR',
        code: 3402,
      },
      invalidKeyInObject: {
        respond: (response: ServerResponse) => {
          respondJson(response, 400, {
            error: googleError(400, 'INVALID_ARGUMENT', 'API_KEY_INVALID'),
          })
        },
        name: 'GEMINI_AUTH_ERROR',
        code: 3402,
      },
      badRequest: {
        respond: (response: ServerResponse) => {
          respondJson(response, 400, [{ error: googleError(400, 'INVALID_ARGUMENT') }])
        },
        name: 'GEMINI_REQUEST_REJECTED',
        code: 3406,
      },
      invalidRequest: {
        respond: (response: ServerResponse) => {
          respondJson(response, 400, {
            error: {
              message:
                'The YouTube video cannot be processed: no supported video format is available for it.',
              code: 'invalid_request',
            },
          })
        },
        name: 'GEMINI_REQUEST_REJECTED',
        code: 3406,
      },
      paymentRequired: {
        respond: (response: ServerResponse) => {
          respondJson(response, 402, { error: googleError(402, 'FAILED_PRECONDITION') })
        },
        name: 'GEMINI_QUOTA_EXCEEDED',
        code: 3403,
      },
      freeTierVerification: {
        respond: (response: ServerResponse) => {
          respondJson(response, 403, {
            error: googleError(403, 'PERMISSION_DENIED', 'FREE_TIER_VERIFICATION_REQUIRED'),
          })
        },
        name: 'GEMINI_QUOTA_EXCEEDED',
        code: 3403,
      },
      billingDisabled: {
        respond: (response: ServerResponse) => {
          respondJson(response, 403, {
            error: googleError(403, 'PERMISSION_DENIED', 'BILLING_DISABLED'),
          })
        },
        name: 'GEMINI_QUOTA_EXCEEDED',
        code: 3403,
      },
      otherReason: {
        respond: (response: ServerResponse) => {
          respondJson(response, 403, {
            error: googleError(403, 'PERMISSION_DENIED', 'API_KEY_SERVICE_BLOCKED'),
          })
        },
        name: 'GEMINI_AUTH_ERROR',
        code: 3402,
      },
      permissionDenied: {
        respond: (response: ServerResponse) => {
          respondJson(response, 403, {
            error: { message: 'The caller does not have permission', code: 'permission_denied' },
          })
        },
        name: 'GEMINI_VIDEO_REJECTED',
        code: 3405,
      },
      notFound: {
        respond: (response: ServerResponse) => {
          respondJson(response, 404, { error: googleError(404, 'NOT_FOUND') })
        },
        name: 'GEMINI_REQUEST_REJECTED',
        code: 3406,
      },
      rateLimited: {
        respond: (response: ServerResponse) => {
          respondJson(response, 429, { error: googleError(429, 'RESOURCE_EXHAUSTED') })
        },
        name: 'GEMINI_RATE_LIMITED',
        code: 3404,
      },
      htmlServerError: {
        respond: respondText(502, 'text/html', '<html><body>Bad Gateway</body></html>'),
        name: 'GEMINI_API_ERROR',
        code: 3409,
      },
      emptyServerError: {
        respond: respondText(503, undefined, ''),
        name: 'GEMINI_API_ERROR',
        code: 3409,
      },
    } satisfies Record<
      string,
      { respond: (response: ServerResponse) => void; name: ErrorName; code: number }
    >),
  )('$name', async ({ data }) => {
    const sdkError = await captureSdkError(data.respond)

    const error = classifyGeminiError(sdkError, new AbortController().signal)

    expectAnalysisError(error, data.name, data.code, sdkError)
  })

  it(caseTitle(cases.invalidJson), async () => {
    const sdkError = await captureSdkError(
      respondText(200, 'application/json', '{"id":"interaction-1","status":'),
    )

    const error = classifyGeminiError(sdkError, new AbortController().signal)

    expect(sdkError).toBeInstanceOf(SyntaxError)
    expectAnalysisError(error, 'GEMINI_RESPONSE_INVALID', 3410, sdkError)
  })

  it(caseTitle(cases.connectionFailure), async () => {
    const sdkError = await captureSdkError((response) => {
      response.socket?.destroy()
    })

    const error = classifyGeminiError(sdkError, new AbortController().signal)

    expect(sdkError).toHaveProperty('name', 'APIConnectionError')
    expectAnalysisError(error, 'GEMINI_NETWORK_ERROR', 3408, sdkError)
  })

  it.each(
    caseRows(cases.aborted, {
      duringRequest: async (controller: AbortController, reason: Error) => {
        const pending = captureSdkError(() => undefined, controller.signal)
        // Abort only after the request has reached the server.
        await vi.waitFor(() => {
          expect(fixtures[0]?.requests).toHaveLength(1)
        })
        controller.abort(reason)
        return pending
      },
      afterHttpFailure: async (controller: AbortController, reason: Error) => {
        const sdkError = await captureSdkError((response) => {
          respondJson(response, 400, [
            { error: googleError(400, 'INVALID_ARGUMENT', 'API_KEY_INVALID') },
          ])
        }, controller.signal)
        controller.abort(reason)
        return sdkError
      },
    }),
  )('$name', async ({ data: rejectAfterAbort }) => {
    const controller = new AbortController()
    const reason = new Error('The analysis deadline expired.')
    const sdkError = await rejectAfterAbort(controller, reason)

    let thrown: unknown
    try {
      classifyGeminiError(sdkError, controller.signal)
    } catch (error) {
      thrown = error
    }

    expect(sdkError).not.toBe(reason)
    // toThrow compares only messages, so the identity of the reason is checked here.
    expect(thrown).toBe(reason)
  })

  it(caseTitle(cases.loggedCause), async () => {
    const marker = 'response-body-marker'
    const sdkError = await captureSdkError(
      respondText(502, 'text/html', `<html><body>${marker}</body></html>`),
    )

    const error = classifyGeminiError(sdkError, new AbortController().signal)
    const logged = JSON.stringify(summarizeCause(error.cause))

    expect(error.cause).toHaveProperty('body', expect.stringContaining(marker) as unknown)
    expect(logged).not.toContain(marker)
    expect(logged).not.toContain(API_KEY)
  })
})
