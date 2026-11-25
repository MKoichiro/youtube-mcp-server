import { gaxios } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { revokeGoogleRefreshToken } from '#src/auth/logout/revokeGoogleRefreshToken'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { revokeGoogleRefreshTokenSuite } from '#test/cases/unit/auth/logout/revokeGoogleRefreshToken'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = revokeGoogleRefreshTokenSuite.cases
const token = 'example+refresh/token&value=1'
const send = vi.fn<typeof fetch>()

beforeEach(() => {
  const previous = gaxios.instance.defaults
  send.mockReset()
  gaxios.instance.defaults = { ...previous, fetchImplementation: send }
  return () => {
    gaxios.instance.defaults = previous
  }
})

describe('revokeGoogleRefreshToken', () => {
  it(caseTitle(cases.request), async () => {
    send.mockResolvedValue(new Response(null, { status: 200 }))
    expect(await revokeGoogleRefreshToken(token, new AbortController().signal)).toStrictEqual(
      success(undefined),
    )
    expect(send).toHaveBeenCalledOnce()
    const [url, options] = send.mock.calls[0]!
    expect(url).toStrictEqual(new URL('https://oauth2.googleapis.com/revoke'))
    expect(options).toMatchObject({ method: 'POST', redirect: 'error', retry: false })
    expect(new Headers(options?.headers).get('content-type')).toBe(
      'application/x-www-form-urlencoded',
    )
    if (!(options?.body instanceof URLSearchParams)) {
      throw new Error('Expected a URL-encoded revocation request.')
    }
    expect(options.body.toString()).toBe(new URLSearchParams({ token }).toString())
  })

  it(caseTitle(cases.invalidToken), async () => {
    send.mockResolvedValue(
      Response.json({ error: 'invalid_token', error_description: token }, { status: 400 }),
    )
    expect(await revokeGoogleRefreshToken(token, new AbortController().signal)).toStrictEqual(
      success(undefined),
    )
    expect(send).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.unconfirmed, {
      invalidRequest: { status: 400, body: JSON.stringify({ error: 'invalid_request' }) },
      invalidGrant: { status: 400, body: JSON.stringify({ error: 'invalid_grant' }) },
      description: {
        status: 400,
        body: JSON.stringify({ error_description: 'invalid_token', detail: token }),
      },
      wrongType: { status: 400, body: JSON.stringify({ error: ['invalid_token'] }) },
      array: { status: 400, body: JSON.stringify([{ error: 'invalid_token' }]) },
      malformed: { status: 400, body: 'invalid_token' },
      empty: { status: 400, body: null },
      unavailable: { status: 503, body: JSON.stringify({ error: 'invalid_token' }) },
      noContent: { status: 204, body: null },
    }),
  )('$name', async ({ data }) => {
    send.mockResolvedValue(new Response(data.body, { status: data.status }))
    const error = expectAuthFailure(
      await revokeGoogleRefreshToken(token, new AbortController().signal),
      EN.AUTH_REVOCATION_UNCONFIRMED,
      3231,
      { reason: 'unexpected-response' },
    )
    expect(error.message).not.toContain(token)
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.connection), async () => {
    send.mockRejectedValue(new Error(token))
    const error = expectAuthFailure(
      await revokeGoogleRefreshToken(token, new AbortController().signal),
      EN.AUTH_REVOCATION_UNCONFIRMED,
      3231,
      { reason: 'request-failed' },
    )
    expect(error.message).not.toContain(token)
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.beforeRequest), async () => {
    const result = await revokeGoogleRefreshToken(token, AbortSignal.abort(new Error(token)))
    expectAuthFailure(result, EN.AUTH_LOGOUT_ABORTED, 3232)
    expect(send).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.stopped, { caller: 'caller', deadline: 'deadline' } as const))(
    '$name',
    async ({ data }) => {
      const caller = new AbortController()
      const deadline = new AbortController()
      using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      send.mockImplementation((_url, options) => {
        const controller = data === 'caller' ? caller : deadline
        controller.abort(new Error(token))
        return Promise.resolve().then(() => {
          options?.signal?.throwIfAborted()
          return new Response(null, { status: 200 })
        })
      })

      const result = await revokeGoogleRefreshToken(token, caller.signal)
      const error =
        data === 'caller'
          ? expectAuthFailure(result, EN.AUTH_LOGOUT_ABORTED, 3232)
          : expectAuthFailure(result, EN.AUTH_REVOCATION_UNCONFIRMED, 3231, { reason: 'timeout' })
      expect(error.message).not.toContain(token)
      expect(timer).toHaveBeenCalledExactlyOnceWith(10_000)
      expect(send).toHaveBeenCalledOnce()
    },
  )

  it.each(caseRows(cases.confirmedOnAbort, { revoked: 200, invalid: 400 }))(
    '$name',
    async ({ data: status }) => {
      const caller = new AbortController()
      const body = status === 400 ? JSON.stringify({ error: 'invalid_token' }) : ''
      const response = new Response(body, { status })
      const readBody = response.text.bind(response)
      vi.spyOn(response, 'text').mockImplementation(async () => {
        const text = await readBody()
        caller.abort()
        return text
      })
      send.mockResolvedValue(response)

      expect(await revokeGoogleRefreshToken(token, caller.signal)).toStrictEqual(success(undefined))
      expect(caller.signal.aborted).toBe(true)
      expect(send).toHaveBeenCalledOnce()
    },
  )
})
