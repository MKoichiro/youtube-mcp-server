import { describe, expect, it } from 'vitest'

import {
  desktopClientFileSchema,
  oauthClientConfigSchema,
} from '#src/auth/clientConfig/desktopClientConfig'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { desktopClientConfigSuite } from '#test/cases/unit/auth/clientConfig/desktopClientConfig'

const cases = desktopClientConfigSuite.cases
const installed = { client_id: 'Example-ID', client_secret: 'Example-Secret' }
const stored = { clientId: 'Example-ID', clientSecret: 'Example-Secret' }

describe('desktopClientConfig', () => {
  it.each(
    caseRows(cases.desktopInput, {
      requiredOnly: { installed },
      additionalFields: {
        installed: { ...installed, project_id: 'example', redirect_uris: ['http://localhost'] },
        extra: true,
      },
    }),
  )('$name', ({ data }) => {
    expect(desktopClientFileSchema.parse(data)).toStrictEqual(stored)
  })

  it(caseTitle(cases.storedInput), () => {
    expect(oauthClientConfigSchema.parse(stored)).toStrictEqual(stored)
  })

  it.each(
    caseRows(cases.invalidDesktopInput, {
      missingInstalled: {},
      webOnly: { web: installed },
      nullInstalled: { installed: null },
      storedFormat: stored,
    }),
  )('$name', ({ data }) => {
    expect(desktopClientFileSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.desktopFormatInStore), () => {
    expect(oauthClientConfigSchema.safeParse({ installed }).success).toBe(false)
  })

  it.each(
    caseRows(cases.missingField, {
      id: {
        file: { client_secret: installed.client_secret },
        saved: { clientSecret: stored.clientSecret },
      },
      secret: { file: { client_id: installed.client_id }, saved: { clientId: stored.clientId } },
    }),
  )('$name', ({ data: { file, saved } }) => {
    expect(desktopClientFileSchema.safeParse({ installed: file }).success).toBe(false)
    expect(oauthClientConfigSchema.safeParse(saved).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidCredential, {
      undefined: undefined,
      null: null,
      number: 42,
      empty: '',
      whitespaceOnly: ' ',
      leadingWhitespace: '\texample',
      trailingWhitespace: 'example\n',
    }),
  )('$name', ({ data: value }) => {
    expect(
      desktopClientFileSchema.safeParse({ installed: { ...installed, client_id: value } }).success,
    ).toBe(false)
    expect(
      desktopClientFileSchema.safeParse({ installed: { ...installed, client_secret: value } })
        .success,
    ).toBe(false)
    expect(oauthClientConfigSchema.safeParse({ ...stored, clientId: value }).success).toBe(false)
    expect(oauthClientConfigSchema.safeParse({ ...stored, clientSecret: value }).success).toBe(
      false,
    )
  })
})
