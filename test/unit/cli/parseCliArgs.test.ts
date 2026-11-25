import { describe, expect, it } from 'vitest'

import { parseCliArgs } from '#src/cli/parseCliArgs'
import { caseRows } from '#test/cases/helpers'
import { parseCliArgsSuite } from '#test/cases/unit/cli/parseCliArgs'

const cases = parseCliArgsSuite.cases

describe('parseCliArgs', () => {
  it.each(
    caseRows(cases.server, {
      default: { args: [], transport: 'stdio' },
      explicit: { args: ['--transport', 'stdio'], transport: 'stdio' },
      equals: { args: ['--transport=http'], transport: 'http' },
      repeated: { args: ['--transport=invalid', '--transport', 'http'], transport: 'http' },
      end: { args: ['--'], transport: 'stdio' },
    }),
  )('$name', ({ data }) => {
    expect(parseCliArgs(data.args)).toStrictEqual({ kind: 'server', transport: data.transport })
  })

  it.each(
    caseRows(cases.auth, {
      login: { args: ['auth', 'login'], expected: { kind: 'login' } },
      use: { args: ['auth', 'use'], expected: { kind: 'use' } },
      logout: { args: ['auth', 'logout'], expected: { kind: 'logout' } },
      path: {
        args: ['auth', 'login', '--client-file', '  client settings.json  '],
        expected: { kind: 'login', clientFilePath: '  client settings.json  ' },
      },
      inlinePath: {
        args: ['auth', 'login', '--client-file=-client.json'],
        expected: { kind: 'login', clientFilePath: '-client.json' },
      },
      end: { args: ['auth', 'use', '--'], expected: { kind: 'use' } },
    }),
  )('$name', ({ data }) => {
    expect(parseCliArgs(data.args)).toStrictEqual(data.expected)
  })

  it.each(
    caseRows(cases.invalid, {
      unknownOption: ['--unknown=private-value'],
      missingTransport: ['--transport'],
      invalidTransport: ['--transport', 'smtp'],
      positional: ['--', 'http'],
      missingAction: ['auth'],
      unknownAction: ['auth', 'unknown'],
      misplacedAuth: ['--transport', 'http', 'auth', 'logout'],
      mixedOption: ['auth', 'login', '--transport', 'stdio'],
      extraArgument: ['auth', 'login', 'client.json'],
      missingFile: ['auth', 'login', '--client-file'],
      emptyFile: ['auth', 'login', '--client-file='],
      repeatedFile: ['auth', 'login', '--client-file', 'first.json', '--client-file=second.json'],
      fileForUse: ['auth', 'use', '--client-file', 'client.json'],
      fileForLogout: ['auth', 'logout', '--client-file=client.json'],
    }),
  )('$name', ({ data }) => {
    expect(parseCliArgs(data)).toBeNull()
  })
})
