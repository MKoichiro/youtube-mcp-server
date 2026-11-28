import { once } from 'node:events'
import { get, type IncomingMessage, Server } from 'node:http'
import { connect, createServer } from 'node:net'
import { text } from 'node:stream/consumers'

import { describe, expect, it, vi } from 'vitest'

import { startLoginCallbackListener } from '#src/auth/login/callback/startLoginCallbackListener'
import { AppError, ERROR_NAMES as EN, type ErrorName } from '#src/errors/index'
import { type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { startLoginCallbackListenerSuite } from '#test/cases/integration/auth/login/callback/startLoginCallbackListener'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = startLoginCallbackListenerSuite.cases
const state = 'example'
const callback = '/?state=example&code=sample'
/**
 * Start a loopback callback listener with the test state.
 *
 * @param signal - Login cancellation signal. Defaults to a fresh signal.
 * @returns The disposable listener.
 * @throws The application error if startup fails.
 */
const open = async (signal = new AbortController().signal) => {
  const started = await startLoginCallbackListener(state, signal)
  if (!started.ok) {
    throw started.error
  }
  return started.data
}

/**
 * Request a path on the loopback listener.
 *
 * @param uri - Listener's base URI.
 * @param path - Path and query to send.
 * @returns The HTTP status and body.
 * @throws Rejects if the request or response read fails.
 */
const send = async (uri: string, path: string) => {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    get(new URL(path, uri), { agent: false }, resolve).once('error', reject)
  })
  return { status: response.statusCode, body: await text(response) }
}

/**
 * Verify the listener's address and rebind its port with a temporary server.
 *
 * @param uri - Callback URI returned by the listener.
 * @returns Resolves after the probe binds and closes.
 * @throws If the address is unexpected or the port cannot be rebound.
 */
const expectPortReleased = async (uri: string) => {
  const address = new URL(uri)
  expect(address.protocol).toBe('http:')
  expect(address.hostname).toBe('127.0.0.1')
  expect(address.pathname).toBe('/')
  expect(Number(address.port)).toBeGreaterThan(0)
  const probe = createServer()
  try {
    await once(probe.listen(Number(address.port), address.hostname), 'listening')
  } finally {
    if (probe.listening) {
      await probe[Symbol.asyncDispose]()
    }
  }
}

/**
 * Assert a callback listener failure.
 *
 * @param result - Outcome from listener startup or callback handling.
 * @param expected - Expected name, numeric code and optional reason.
 * @returns No value.
 * @throws If the result succeeds or its error fields differ from the expectation.
 */
const expectListenerFailure = (
  result: Result<unknown>,
  expected: { name: ErrorName; code: number; params?: { reason: string } },
) => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(expected.name)
  expect(error.code).toBe(expected.code)
  expect(error.params).toStrictEqual(expected.params ?? {})
  expect(error).not.toHaveProperty('cause')
}

describe('startLoginCallbackListener', () => {
  it.each(
    caseRows(cases.callback, {
      accepted: { path: callback, status: 200, error: null },
      denied: {
        path: '/?state=example&error=access_denied',
        status: 200,
        error: { name: EN.AUTH_CONSENT_DENIED, code: 3220 },
      },
      provider: {
        path: '/?state=example&error=server_error',
        status: 200,
        error: { name: EN.AUTH_CONSENT_FAILED, code: 3221 },
      },
      state: {
        path: '/?state=other&code=sample',
        status: 400,
        error: { name: EN.AUTH_CALLBACK_INVALID, code: 3219, params: { reason: 'state-mismatch' } },
      },
      malformed: {
        path: '/?state=example',
        status: 400,
        error: {
          name: EN.AUTH_CALLBACK_INVALID,
          code: 3219,
          params: { reason: 'invalid-parameters' },
        },
      },
    }),
  )('$name', async ({ data }) => {
    await using listener = await open()
    const reply = await send(listener.redirectUri, data.path)
    expect(reply.status).toBe(data.status)
    expect(reply.body).toContain('Return to the terminal.')
    const result = await listener.result
    if (data.error === null) {
      expect(result).toStrictEqual(success('sample'))
    } else {
      expectListenerFailure(result, data.error)
    }
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.unrelated), async () => {
    await using listener = await open()
    expect((await send(listener.redirectUri, '/icon.ico')).status).toBe(404)
    expect((await send(listener.redirectUri, callback)).status).toBe(200)
    expect(await listener.result).toStrictEqual(success('sample'))
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.beforeStart), async () => {
    using listen = vi.spyOn(Server.prototype, 'listen')
    expectListenerFailure(await startLoginCallbackListener(state, AbortSignal.abort()), {
      name: EN.AUTH_LOGIN_ABORTED,
      code: 3208,
    })
    expect(listen).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.duringStartup), async () => {
    using listen = vi.spyOn(Server.prototype, 'listen')
    const controller = new AbortController()
    const starting = startLoginCallbackListener(state, controller.signal)
    controller.abort()
    expectListenerFailure(await starting, { name: EN.AUTH_LOGIN_ABORTED, code: 3208 })
    const server = listen.mock.contexts[0]
    expect(server).toBeInstanceOf(Server)
    expect(server).toHaveProperty('listening', false)
  })

  it(caseTitle(cases.interrupted), async () => {
    const controller = new AbortController()
    await using listener = await open(controller.signal)
    controller.abort()
    expectListenerFailure(await listener.result, { name: EN.AUTH_LOGIN_ABORTED, code: 3208 })
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.disposed), async () => {
    await using listener = await open()
    await Promise.all([listener[Symbol.asyncDispose](), listener[Symbol.asyncDispose]()])
    expectListenerFailure(await listener.result, { name: EN.AUTH_LOGIN_ABORTED, code: 3208 })
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.deadline), async () => {
    const deadline = new AbortController()
    using timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    await using listener = await open()
    expect(timeout).toHaveBeenCalledExactlyOnceWith(600_000)
    deadline.abort(new DOMException('Test deadline.', 'TimeoutError'))
    expectListenerFailure(await listener.result, { name: EN.AUTH_CALLBACK_TIMEOUT, code: 3222 })
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.serverFailure), async () => {
    using listen = vi.spyOn(Server.prototype, 'listen')
    await using listener = await open()
    const server = listen.mock.contexts[0]
    if (!(server instanceof Server)) {
      throw new Error('Expected the HTTP listener.')
    }
    server.emit('error', new Error('Test server error.'))
    expectListenerFailure(await listener.result, {
      name: EN.AUTH_CALLBACK_LISTENER_FAILED,
      code: 3217,
    })
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.startFailure), async () => {
    using listen = vi.spyOn(Server.prototype, 'listen').mockImplementationOnce(() => {
      throw new Error('Test startup failure.')
    })
    expectListenerFailure(await startLoginCallbackListener(state, new AbortController().signal), {
      name: EN.AUTH_CALLBACK_LISTENER_FAILED,
      code: 3217,
    })
    expect(listen).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.firstResult, {
      callbackFirst: { abortFirst: false, status: 200, error: null },
      abortFirst: {
        abortFirst: true,
        status: 410,
        error: { name: EN.AUTH_LOGIN_ABORTED, code: 3208 },
      },
    }),
  )('$name', async ({ data }) => {
    using listen = vi.spyOn(Server.prototype, 'listen')
    const controller = new AbortController()
    await using listener = await open(controller.signal)
    const server = listen.mock.contexts[0]
    if (!(server instanceof Server)) {
      throw new Error('Expected the HTTP listener.')
    }
    /**
     * Abort login while testing the callback listener.
     *
     * @returns No value.
     */
    const abort = () => controller.abort()
    if (data.abortFirst) {
      server.prependOnceListener('request', abort)
    } else {
      server.once('request', abort)
    }
    expect((await send(listener.redirectUri, callback)).status).toBe(data.status)
    const result = await listener.result
    if (data.error === null) {
      expect(result).toStrictEqual(success('sample'))
    } else {
      expectListenerFailure(result, data.error)
    }
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.remainingConnection), async () => {
    await using listener = await open()
    const address = new URL(listener.redirectUri)
    const extra = connect(Number(address.port), address.hostname)
    try {
      await once(extra, 'connect')
      const closed = once(extra, 'close')
      const reply = await send(listener.redirectUri, callback)
      expect(reply.body).toBe('Authorization code received. Return to the terminal.')
      expect(await listener.result).toStrictEqual(success('sample'))
      await closed
      await expectPortReleased(listener.redirectUri)
    } finally {
      extra.destroy()
    }
  })
})
