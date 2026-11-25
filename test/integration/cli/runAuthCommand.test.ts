import { beforeEach, describe, expect, it, vi } from 'vitest'

import { runChannelSelection } from '#src/auth/channelSelection/runChannelSelection'
import { runChannelLogin } from '#src/auth/login/runChannelLogin'
import { runChannelLogout } from '#src/auth/logout/runChannelLogout'
import type { AuthStore } from '#src/auth/store/authStore'
import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { chooseChannelInTerminal, writeAuthTerminal } from '#src/cli/authTerminal'
import type { CliCommand } from '#src/cli/parseCliArgs'
import { runAuthCommand } from '#src/cli/runAuthCommand'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runAuthCommandSuite } from '#test/cases/integration/cli/runAuthCommand'

vi.mock('#src/auth/store/resolveAuthStore', () => ({ resolveAuthStore: vi.fn() }))
vi.mock('#src/auth/login/runChannelLogin', () => ({ runChannelLogin: vi.fn() }))
vi.mock('#src/auth/logout/runChannelLogout', () => ({ runChannelLogout: vi.fn() }))
vi.mock('#src/auth/channelSelection/runChannelSelection', () => ({ runChannelSelection: vi.fn() }))
vi.mock('#src/cli/authTerminal', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/cli/authTerminal')>()),
  writeAuthTerminal: vi.fn(),
}))

const cases = runAuthCommandSuite.cases
const store: AuthStore = { readRecord: vi.fn(), withWriteLock: vi.fn() }
const commands = {
  login: { kind: 'login' },
  use: { kind: 'use' },
  logout: { kind: 'logout' },
} as const satisfies Record<string, CliCommand>

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(resolveAuthStore).mockReturnValue(success(store))
})

describe('runAuthCommand', () => {
  it.each(
    caseRows(cases.login, {
      named: {
        command: { kind: 'login', clientFilePath: '  local client.json  ' },
        displayName: 'Demo\nChannel',
        expected: 'Connected YouTube channel "Demo\\nChannel" ["channel-a"].',
      },
      unnamed: {
        command: { kind: 'login' },
        displayName: null,
        expected: 'Connected YouTube channel (name unavailable) ["channel-a"].',
      },
    } as const),
  )('$name', async ({ data }) => {
    const signal = new AbortController().signal
    const url = 'https://example.invalid/consent?state=example-state'
    vi.mocked(runChannelLogin).mockImplementationOnce((_store, options) => {
      expect(options.showAuthorizationUrl(url)).toBeUndefined()
      return Promise.resolve(success({ channelId: 'channel-a', displayName: data.displayName }))
    })

    expect(await runAuthCommand(data.command, signal)).toStrictEqual(success(data.expected))
    expect(runChannelLogin).toHaveBeenCalledOnce()
    const [receivedStore, options] = vi.mocked(runChannelLogin).mock.calls[0]!
    expect(receivedStore).toBe(store)
    expect(options.signal).toBe(signal)
    if ('clientFilePath' in data.command) {
      expect(options.clientFilePath).toBe(data.command.clientFilePath)
    } else {
      expect(options).not.toHaveProperty('clientFilePath')
    }
    expect(writeAuthTerminal).toHaveBeenCalledExactlyOnceWith(
      `Open this URL in a browser on this computer:\n${url}\n`,
    )
    expect(runChannelSelection).not.toHaveBeenCalled()
    expect(runChannelLogout).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.use), async () => {
    const signal = new AbortController().signal
    vi.mocked(runChannelSelection).mockResolvedValue(success('channel\u202eB'))
    expect(await runAuthCommand(commands.use, signal)).toStrictEqual(
      success('Selected YouTube channel "channel\\u202eB".'),
    )
    expect(runChannelSelection).toHaveBeenCalledExactlyOnceWith(store, {
      chooseChannel: chooseChannelInTerminal,
      signal,
    })
    expect(runChannelLogin).not.toHaveBeenCalled()
    expect(runChannelLogout).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.logout), async () => {
    const signal = new AbortController().signal
    vi.mocked(runChannelLogout).mockResolvedValue(success(undefined))
    expect(await runAuthCommand(commands.logout, signal)).toStrictEqual(
      success('Logout completed.'),
    )
    expect(runChannelLogout).toHaveBeenCalledExactlyOnceWith(store, signal)
    expect(runChannelLogin).not.toHaveBeenCalled()
    expect(runChannelSelection).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.storeFailure, commands))('$name', async ({ data }) => {
    const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
    vi.mocked(resolveAuthStore).mockReturnValue(problem)
    expect(await runAuthCommand(data, new AbortController().signal)).toBe(problem)
    expect(runChannelLogin).not.toHaveBeenCalled()
    expect(runChannelSelection).not.toHaveBeenCalled()
    expect(runChannelLogout).not.toHaveBeenCalled()
    expect(writeAuthTerminal).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.operationFailure, commands))('$name', async ({ data }) => {
    const problems = {
      login: failure(EN.AUTH_CHANNEL_UNCONFIRMED),
      use: failure(EN.AUTH_CHANNEL_SELECTION_ABORTED),
      logout: failure(EN.AUTH_REVOCATION_UNCONFIRMED, { params: { reason: 'timeout' } }),
    }
    vi.mocked(runChannelLogin).mockResolvedValue(problems.login)
    vi.mocked(runChannelSelection).mockResolvedValue(problems.use)
    vi.mocked(runChannelLogout).mockResolvedValue(problems.logout)
    expect(await runAuthCommand(data, new AbortController().signal)).toBe(problems[data.kind])
    expect(writeAuthTerminal).not.toHaveBeenCalled()
  })
})
