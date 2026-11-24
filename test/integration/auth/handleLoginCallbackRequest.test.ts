import { type IncomingMessage, request, type RequestOptions } from 'node:http'
import { text } from 'node:stream/consumers'

import { beforeEach, describe, expect, it } from 'vitest'

import { failure, success } from '#lib/result/index'
import { handleLoginCallbackRequest } from '#src/auth/handleLoginCallbackRequest'
import { caseRows } from '#test/cases/helpers'
import { handleLoginCallbackRequestSuite } from '#test/cases/integration/auth/handleLoginCallbackRequest'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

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
      code: { path: validPath, status: 200, body: successBody, result: accepted },
      denied: {
        path: '/?state=example&error=access_denied',
        status: 200,
        body: failureBody,
        result: failure('access-denied'),
      },
      provider: {
        path: '/?state=example&error=server_error&error_description=private-detail',
        status: 200,
        body: failureBody,
        result: failure('authorization-failed'),
      },
      state: {
        path: '/?state=other&code=private-code',
        status: 400,
        body: failureBody,
        result: failure('state-mismatch'),
      },
      malformed: {
        path: '/?state=example&error=access_denied&code=private-code',
        status: 400,
        body: failureBody,
        result: failure('invalid-callback'),
      },
    }),
  )('$name', async ({ data }) => {
    const reply = await send(data.path)
    expect(reply.headers['content-type']).toBe('text/plain; charset=utf-8')
    expect(reply.status).toBe(data.status)
    expect(reply.body).toBe(data.body)
    expect(reply.result).toStrictEqual(data.result)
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
