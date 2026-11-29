import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, vi } from 'vitest'

import { resolveGoogleTokenAccess } from '#src/auth/resolveGoogleTokenAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveGoogleTokenAccessSuite } from '#test/cases/unit/auth/resolveGoogleTokenAccess'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = resolveGoogleTokenAccessSuite.cases
const read = 'https://www.googleapis.com/auth/youtube.readonly'
const write = 'https://www.googleapis.com/auth/youtube.force-ssl'
const tokens = {
  accessToken: 'example-access',
  refreshToken: 'example-refresh',
  grantedScopes: null,
}
const info = { aud: 'example-client', expiry_date: 1000, scopes: [write] }

/**
 * Creates a client whose token lookup can be observed without sending a request.
 *
 * @returns A fresh client and its lookup spy, which rejects unless a test provides a response.
 */
const createClient = () => {
  const client = new OAuth2Client()
  const lookup = vi.spyOn(client, 'getTokenInfo').mockRejectedValue(new Error('Unexpected lookup'))
  return { client, lookup }
}

describe('resolveGoogleTokenAccess', () => {
  it.each(
    caseRows(cases.reported, {
      read: { scopes: [read], access: 'readOnly' },
      both: { scopes: [read, write], access: 'readWrite' },
    }),
  )('$name', async ({ data }) => {
    const { client, lookup } = createClient()
    const result = await resolveGoogleTokenAccess({ ...tokens, grantedScopes: data.scopes }, client)
    expect(result).toStrictEqual(success(data.access))
    expect(lookup).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.reportedDenied, { empty: [], unrelated: ['email'] }))(
    '$name',
    async ({ data }) => {
      const { client, lookup } = createClient()
      const result = await resolveGoogleTokenAccess({ ...tokens, grantedScopes: data }, client)
      expectAuthFailure(result, EN.AUTH_SCOPE_NOT_GRANTED, 3227)
      expect(lookup).not.toHaveBeenCalled()
    },
  )

  it.each(
    caseRows(cases.lookup, {
      read: { scopes: [read], access: 'readOnly' },
      both: { scopes: [write, read], access: 'readWrite' },
    }),
  )('$name', async ({ data }) => {
    const { client, lookup } = createClient()
    lookup.mockResolvedValue({ ...info, scopes: data.scopes })
    expect(await resolveGoogleTokenAccess(tokens, client)).toStrictEqual(success(data.access))
    expect(lookup).toHaveBeenCalledExactlyOnceWith(tokens.accessToken)
  })

  it.each(caseRows(cases.lookupDenied, { empty: [], unrelated: ['email'] }))(
    '$name',
    async ({ data }) => {
      const { client, lookup } = createClient()
      lookup.mockResolvedValue({ ...info, scopes: data })
      expectAuthFailure(
        await resolveGoogleTokenAccess(tokens, client),
        EN.AUTH_SCOPE_NOT_GRANTED,
        3227,
      )
      expect(lookup).toHaveBeenCalledExactlyOnceWith(tokens.accessToken)
    },
  )

  it.each(caseRows(cases.malformed, { string: write, mixed: [7, write] }))(
    '$name',
    async ({ data }) => {
      const { client, lookup } = createClient()
      // @ts-expect-error The simulated response violates the SDK's string array type.
      lookup.mockResolvedValue({ ...info, scopes: data })
      expectAuthFailure(
        await resolveGoogleTokenAccess(tokens, client),
        EN.AUTH_SCOPE_NOT_GRANTED,
        3227,
      )
      expect(lookup).toHaveBeenCalledExactlyOnceWith(tokens.accessToken)
    },
  )

  it.each(caseRows(cases.aborted, { reported: [write], omitted: null }))(
    '$name',
    async ({ data }) => {
      const { client, lookup } = createClient()
      const reason = new Error('Cancelled before lookup')
      const signal = AbortSignal.abort(reason)
      await expect(
        resolveGoogleTokenAccess({ ...tokens, grantedScopes: data }, client, signal),
      ).rejects.toBe(reason)
      expect(lookup).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.abortedDuringLookup), async () => {
    const { client, lookup } = createClient()
    const controller = new AbortController()
    const reason = new Error('Cancelled during lookup')
    lookup.mockImplementation(() => {
      controller.abort(reason)
      return Promise.resolve(info)
    })
    await expect(resolveGoogleTokenAccess(tokens, client, controller.signal)).rejects.toBe(reason)
    expect(lookup).toHaveBeenCalledExactlyOnceWith(tokens.accessToken)
  })

  it(caseTitle(cases.lookupError), async () => {
    const { client, lookup } = createClient()
    const error = new Error('Lookup failed')
    lookup.mockRejectedValue(error)
    await expect(resolveGoogleTokenAccess(tokens, client)).rejects.toBe(error)
    expect(lookup).toHaveBeenCalledExactlyOnceWith(tokens.accessToken)
  })
})
