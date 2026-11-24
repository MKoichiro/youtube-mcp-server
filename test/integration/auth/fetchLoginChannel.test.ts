import { AuthClient, type OAuth2ClientOptions } from 'google-auth-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { fetchLoginChannel } from '#src/auth/fetchLoginChannel'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchLoginChannelSuite } from '#test/cases/integration/auth/fetchLoginChannel'

const cases = fetchLoginChannelSuite.cases
const token = 'example-token'
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// SDK とそのインターセプターはそのまま使い，このテストで生成する認可クライアントの HTTP 送信先だけを差し替える．
vi.mock('google-auth-library', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('google-auth-library')>()
  return {
    ...sdk,
    OAuth2Client: class extends sdk.OAuth2Client {
      constructor(options: OAuth2ClientOptions) {
        super(options)
        this.transporter.defaults.fetchImplementation = send
      }
    },
  }
})

beforeEach(() => {
  send.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('fetchLoginChannel', () => {
  it(caseTitle(cases.request), async () => {
    vi.stubEnv('GOOGLE_CLOUD_UNIVERSE_DOMAIN', 'alternative.invalid')
    using log = vi.spyOn(AuthClient.log, 'info')
    const channels = new Map([
      ['Bearer first-token', { id: 'channel-one', snippet: { title: 'First' } }],
      ['Bearer second-token', { id: 'channel-two' }],
    ])
    send.mockImplementation((_url, options) => {
      const bearer = new Headers(options?.headers).get('authorization')
      return Promise.resolve(Response.json({ items: [channels.get(bearer ?? '')] }))
    })
    const first = new AbortController()
    const second = new AbortController()
    expect(
      await Promise.all([
        fetchLoginChannel('first-token', first.signal),
        fetchLoginChannel('second-token', second.signal),
      ]),
    ).toStrictEqual([
      success({ channelId: 'channel-one', displayName: 'First' }),
      success({ channelId: 'channel-two', displayName: null }),
    ])

    expect(send).toHaveBeenCalledTimes(2)
    for (const [url, options] of send.mock.calls) {
      const target = new URL(url instanceof Request ? url.url : url)
      expect(target.origin).toBe('https://youtube.googleapis.com')
      expect(target.pathname).toBe('/youtube/v3/channels')
      expect(Object.fromEntries(target.searchParams)).toStrictEqual({
        mine: 'true',
        part: 'snippet',
        maxResults: '2',
        fields: 'items(id,snippet/title),nextPageToken,prevPageToken,pageInfo/totalResults',
      })
      expect(options?.method).toBe('GET')
      expect(options?.redirect).toBe('error')
    }
    expect(log).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.page, {
      continuation: {
        body: JSON.stringify({ items: [{ id: 'one' }], nextPageToken: 'more' }),
        error: 'login-channel-unconfirmed',
      },
      invalid: { body: JSON.stringify({ items: {} }), error: 'invalid-channel-response' },
      unreadable: { body: 'private invalid JSON', error: 'invalid-channel-response' },
    }),
  )('$name', async ({ data }) => {
    send.mockResolvedValue(new Response(data.body))
    expect(await fetchLoginChannel(token, new AbortController().signal)).toStrictEqual(
      failure(data.error),
    )
    expect(send).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.http, {
      unauthorized: { status: 401, reason: 'authError', error: 'channel-access-denied' },
      forbidden: { status: 403, reason: 'forbidden', error: 'channel-access-denied' },
      quota: { status: 403, reason: 'quotaExceeded', error: 'channel-quota-exceeded' },
      rate: { status: 403, reason: 'rateLimitExceeded', error: 'channel-rate-limited' },
      tooMany: { status: 429, reason: '', error: 'channel-rate-limited' },
      server: { status: 503, reason: '', error: 'channel-request-failed' },
    }),
  )('$name', async ({ data }) => {
    send.mockResolvedValue(
      Response.json(
        { error: { message: 'private diagnostic', errors: [{ reason: data.reason }] } },
        { status: data.status },
      ),
    )
    expect(await fetchLoginChannel(token, new AbortController().signal)).toStrictEqual(
      failure(data.error),
    )
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.network), async () => {
    send.mockRejectedValue(new Error('private network diagnostic'))
    expect(await fetchLoginChannel(token, new AbortController().signal)).toStrictEqual(
      failure('channel-request-failed'),
    )
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.beforeRequest), async () => {
    expect(await fetchLoginChannel(token, AbortSignal.abort('private reason'))).toStrictEqual(
      failure('login-aborted'),
    )
    expect(send).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.stopped, { caller: 'login-aborted', timeout: 'login-timeout' }))(
    '$name',
    async ({ data: reason }) => {
      const caller = new AbortController()
      const deadline = new AbortController()
      using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      send.mockImplementation((_url, options) => {
        if (reason === 'login-timeout') {
          deadline.abort(new DOMException('private deadline', 'TimeoutError'))
        } else {
          caller.abort(new Error('private interruption'))
        }
        options?.signal?.throwIfAborted()
        return Promise.resolve(Response.json({ items: [{ id: 'unexpected' }] }))
      })
      expect(await fetchLoginChannel(token, caller.signal)).toStrictEqual(failure(reason))
      expect(timer).toHaveBeenCalledExactlyOnceWith(10_000)
      expect(send).toHaveBeenCalledOnce()
    },
  )
})
