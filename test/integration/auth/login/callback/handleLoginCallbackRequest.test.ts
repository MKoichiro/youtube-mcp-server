import { type IncomingMessage, request, type RequestOptions } from 'node:http'
import { text } from 'node:stream/consumers'

import { assert, beforeEach, describe, expect, it } from 'vitest'

import { handleLoginCallbackRequest } from '#src/auth/login/callback/handleLoginCallbackRequest'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows } from '#test/cases/helpers'
import { handleLoginCallbackRequestSuite } from '#test/cases/integration/auth/login/callback/handleLoginCallbackRequest'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = handleLoginCallbackRequestSuite.cases
const successBody = 'Authorization code received. Return to the terminal.'
const failureBody = 'Google sign-in did not complete. Return to the terminal.'
const validPath = `/?${new URLSearchParams({ state: 'example', code: 'sample+code' }).toString()}`
const accepted = success('sample+code')

describe('handleLoginCallbackRequest', () => {
  let server: YoutubeHttpServer
  let results: ReturnType<typeof handleLoginCallbackRequest>[]

  beforeEach(async () => {
    results = []
    server = await createYoutubeHttpServer((incoming, outgoing) => {
      results.push(
        handleLoginCallbackRequest(incoming, outgoing, new URL(server.rootUrl), 'example'),
      )
    })
    return server.close
  })

  /**
   * Send a callback to the test server and inspect its response and handler outcome.
   *
   * @param path - Callback path and query relative to the server.
   * @param options - Optional Node.js request settings. Defaults to the standard GET request.
   * @returns The status, headers, body and handler result.
   * @throws If the request fails or the response headers or handler count fail validation.
   */
  const send = async (path: string, options: RequestOptions = {}) => {
    const received = await new Promise<IncomingMessage>((resolve, reject) => {
      const outgoing = request(new URL(path, server.rootUrl), options, resolve)
      outgoing.once('error', reject)
      outgoing.end()
    })
    const body = await text(received)
    expect(received.headers['cache-control']).toBe('no-store')
    expect(received.headers['referrer-policy']).toBe('no-referrer')
    expect(received.headers.connection).toBe('close')
    expect(results).toHaveLength(1)
    return { status: received.statusCode, headers: received.headers, body, result: results.shift() }
  }

  it.each(
    caseRows(cases.callback, {
      code: { path: validPath, status: 200, body: successBody, error: null },
      denied: {
        path: '/?state=example&error=access_denied',
        status: 200,
        body: failureBody,
        error: { name: EN.AUTH_CONSENT_DENIED, code: 3220, params: {} },
      },
      provider: {
        path: '/?state=example&error=server_error&error_description=private-detail',
        status: 200,
        body: failureBody,
        error: { name: EN.AUTH_CONSENT_FAILED, code: 3221, params: {} },
      },
      state: {
        path: '/?state=other&code=private-code',
        status: 400,
        body: failureBody,
        error: { name: EN.AUTH_CALLBACK_INVALID, code: 3219, params: { reason: 'state-mismatch' } },
      },
      malformed: {
        path: '/?state=example&error=access_denied&code=private-code',
        status: 400,
        body: failureBody,
        error: {
          name: EN.AUTH_CALLBACK_INVALID,
          code: 3219,
          params: { reason: 'invalid-parameters' },
        },
      },
    }),
  )('$name', async ({ data }) => {
    const reply = await send(data.path)
    expect(reply.headers['content-type']).toBe('text/plain; charset=utf-8')
    expect(reply.status).toBe(data.status)
    expect(reply.body).toBe(data.body)
    if (data.error === null) {
      expect(reply.result).toStrictEqual(accepted)
    } else {
      assert.isDefined(reply.result)
      const error = expectFailureResult(reply.result)
      expect(error).toBeInstanceOf(AppError)
      expect(error.name).toBe(data.error.name)
      expect(error.code).toBe(data.error.code)
      expect(error.params).toStrictEqual(data.error.params)
      expect(error).not.toHaveProperty('cause')
      expect(error.message).not.toMatch(/private-code|private-detail|server_error|access_denied/)
    }
  })

  it.each(
    caseRows(cases.unrelated, {
      path: { path: '/icon.ico', options: {}, status: 404 },
      host: { path: validPath, options: { headers: { host: 'localhost' } }, status: 404 },
      port: { path: validPath, options: { headers: { host: '127.0.0.1' } }, status: 404 },
      method: { path: validPath, options: { method: 'POST' }, status: 405 },
    }),
  )('$name', async ({ data }) => {
    const reply = await send(data.path, data.options)
    expect(reply.status).toBe(data.status)
    expect(reply.headers.allow).toBe(data.status === 405 ? 'GET' : undefined)
    expect(reply.body).toBe('')
    expect(reply.result).toBeUndefined()
    expect((await send(validPath)).result).toStrictEqual(accepted)
  })
})
