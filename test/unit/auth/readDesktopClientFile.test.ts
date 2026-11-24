import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { beforeEach, describe, expect, it } from 'vitest'

import { readDesktopClientFile } from '#src/auth/readDesktopClientFile'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readDesktopClientFileSuite } from '#test/cases/unit/auth/readDesktopClientFile'

const cases = readDesktopClientFileSuite.cases
const installed = { client_id: 'Example-ID', client_secret: 'Example-Secret' }
const json = JSON.stringify({ installed, ignored: true })

describe('readDesktopClientFile', () => {
  let file: string

  beforeEach(async () => {
    const directory = await mkdtemp(join(tmpdir(), 'youtube-mcp-client-'))
    file = join(directory, 'client.json')
    return () => rm(directory, { recursive: true, force: true })
  })

  it.each(caseRows(cases.valid, { plain: json, bom: `\uFEFF${json}` }))(
    '$name',
    async ({ data }) => {
      await writeFile(file, data)
      expect(await readDesktopClientFile(file)).toStrictEqual({
        ok: true,
        data: { clientId: installed.client_id, clientSecret: installed.client_secret },
      })
    },
  )

  it.each(
    caseRows(cases.invalidJson, {
      empty: '',
      syntax: json.slice(0, -1),
      encoding: Buffer.concat([
        Buffer.from('{"installed":{"client_id":"Example-ID","client_secret":"Example-'),
        Buffer.from([0xff]),
        Buffer.from('Secret"}}'),
      ]),
    }),
  )('$name', async ({ data }) => {
    await writeFile(file, data)
    expect(await readDesktopClientFile(file)).toStrictEqual({
      ok: false,
      error: 'invalid-client-json',
    })
  })

  it.each(
    caseRows(cases.invalidConfig, {
      web: { web: installed },
      missingSecret: { installed: { client_id: installed.client_id } },
    }),
  )('$name', async ({ data }) => {
    await writeFile(file, JSON.stringify(data))
    expect(await readDesktopClientFile(file)).toStrictEqual({
      ok: false,
      error: 'invalid-client-config',
    })
  })

  it(caseTitle(cases.missingFile), async () => {
    expect(await readDesktopClientFile(file)).toStrictEqual({
      ok: false,
      error: 'client-file-unreadable',
    })
  })
})
