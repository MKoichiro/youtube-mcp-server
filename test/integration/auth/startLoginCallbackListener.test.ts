import { once } from 'node:events'
import { get, type IncomingMessage, Server } from 'node:http'
import { connect, createServer } from 'node:net'
import { text } from 'node:stream/consumers'

import { describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { startLoginCallbackListener } from '#src/auth/startLoginCallbackListener'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { startLoginCallbackListenerSuite } from '#test/cases/integration/auth/startLoginCallbackListener'

const cases = startLoginCallbackListenerSuite.cases
const state = 'example'
const callback = '/?state=example&code=sample'
const open = async (signal = new AbortController().signal) => {
  const started = await startLoginCallbackListener(state, signal)
  if (!started.ok) {
    throw new Error(started.error)
  }
  return started.data
}

const send = async (uri: string, path: string) => {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    get(new URL(path, uri), { agent: false }, resolve).once('error', reject)
  })
  return { status: response.statusCode, body: await text(response) }
}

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

describe('startLoginCallbackListener', () => {
  it.each(
    caseRows(cases.callback, {
      accepted: { path: callback, status: 200, result: success('sample') },
      denied: {
        path: '/?state=example&error=access_denied',
        status: 200,
        result: failure('access-denied'),
      },
      provider: {
        path: '/?state=example&error=server_error',
        status: 200,
        result: failure('authorization-failed'),
      },
      state: { path: '/?state=other&code=sample', status: 400, result: failure('state-mismatch') },
      malformed: { path: '/?state=example', status: 400, result: failure('invalid-callback') },
    }),
  )('$name', async ({ data }) => {
    await using listener = await open()
    const reply = await send(listener.redirectUri, data.path)
    expect(reply.status).toBe(data.status)
    expect(reply.body).toContain('Return to the terminal.')
    expect(await listener.result).toStrictEqual(data.result)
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
    expect(await startLoginCallbackListener(state, AbortSignal.abort())).toStrictEqual(
      failure('login-aborted'),
    )
    expect(listen).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.duringStartup), async () => {
    using listen = vi.spyOn(Server.prototype, 'listen')
    const controller = new AbortController()
    const starting = startLoginCallbackListener(state, controller.signal)
    controller.abort()
    expect(await starting).toStrictEqual(failure('login-aborted'))
    const server = listen.mock.contexts[0]
    expect(server).toBeInstanceOf(Server)
    expect(server).toHaveProperty('listening', false)
  })

  it(caseTitle(cases.interrupted), async () => {
    const controller = new AbortController()
    await using listener = await open(controller.signal)
    controller.abort()
    expect(await listener.result).toStrictEqual(failure('login-aborted'))
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.disposed), async () => {
    await using listener = await open()
    await Promise.all([listener[Symbol.asyncDispose](), listener[Symbol.asyncDispose]()])
    expect(await listener.result).toStrictEqual(failure('login-aborted'))
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.deadline), async () => {
    const deadline = new AbortController()
    using timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    await using listener = await open()
    expect(timeout).toHaveBeenCalledExactlyOnceWith(600_000)
    deadline.abort(new DOMException('Test deadline.', 'TimeoutError'))
    expect(await listener.result).toStrictEqual(failure('login-timeout'))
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
    expect(await listener.result).toStrictEqual(failure('callback-listener-failed'))
    await expectPortReleased(listener.redirectUri)
  })

  it(caseTitle(cases.startFailure), async () => {
    using listen = vi.spyOn(Server.prototype, 'listen').mockImplementationOnce(() => {
      throw new Error('Test startup failure.')
    })
    expect(await startLoginCallbackListener(state, new AbortController().signal)).toStrictEqual(
      failure('callback-listener-failed'),
    )
    expect(listen).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.firstResult, {
      callbackFirst: { abortFirst: false, status: 200, result: success('sample') },
      abortFirst: { abortFirst: true, status: 410, result: failure('login-aborted') },
    }),
  )('$name', async ({ data }) => {
    using listen = vi.spyOn(Server.prototype, 'listen')
    const controller = new AbortController()
    await using listener = await open(controller.signal)
    const server = listen.mock.contexts[0]
    if (!(server instanceof Server)) {
      throw new Error('Expected the HTTP listener.')
    }
    const abort = () => controller.abort()
    if (data.abortFirst) {
      server.prependOnceListener('request', abort)
    } else {
      server.once('request', abort)
    }
    expect((await send(listener.redirectUri, callback)).status).toBe(data.status)
    expect(await listener.result).toStrictEqual(data.result)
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
