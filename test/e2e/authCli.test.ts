import { fork } from 'node:child_process'
import { once } from 'node:events'

import { describe, expect, it } from 'vitest'

import { authCliSuite } from '#test/cases/e2e/authCli'
import { caseRows } from '#test/cases/helpers'

const cases = authCliSuite.cases
const entry = new URL('../../dist/src/index.js', import.meta.url)
const fixture = new URL('../fixtures/authCliStore.ts', import.meta.url)
const prompt = 'Select a channel (1-2): '
const menu = '1. "Shared" ["channel-a"] [active]\n2. "Shared" ["channel-b"]\n' + prompt
const interrupted =
  'Channel selection was interrupted. Run auth use again to choose a channel. [3230]\n'
type PromptInput = '2\n' | '' | 'SIGINT' | 'SIGTERM'

/**
 * Wait for the menu before sending a number, EOF or a signal. Capture terminal output and the persisted ID.
 *
 * @param args - Arguments following the auth subcommand.
 * @param input - Terminal response or signal to send after the menu appears. Omit to close stdin immediately.
 * @returns Resolves with the exit status, captured output and messages written over IPC.
 * @throws Rejects if the child process emits a startup error.
 */
const runAuth = async (args: string[], input?: PromptInput) => {
  const child = fork(entry, ['auth', ...args], {
    execArgv: ['--import', fixture.href],
    silent: true,
    env: {
      ...process.env,
      NODE_OPTIONS: '',
      YOUTUBE_API_KEY: '',
      LOG_LEVEL: 'info',
      AUTH_CLI_TEST_CHANNELS: input === undefined ? 'empty' : 'ready',
    },
  })
  const writes: unknown[] = []
  let stdout = ''
  let stderr = ''
  let answered = false
  child.on('message', (message) => writes.push(message))
  child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
    stdout += chunk
  })
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk
    if (input !== undefined && !answered && stderr.includes(prompt)) {
      answered = true
      if (input === 'SIGINT' || input === 'SIGTERM') {
        child.kill(input)
      } else {
        child.stdin?.end(input)
      }
    }
  })
  if (input === undefined) {
    child.stdin?.end()
  }

  const timeout = setTimeout(() => child.kill('SIGKILL'), 15_000)
  try {
    const [code, signal] = (await once(child, 'close')) as [number | null, NodeJS.Signals | null]
    return { code, signal, stdout, stderr, writes }
  } finally {
    clearTimeout(timeout)
  }
}

describe('built auth CLI', { timeout: 20_000 }, () => {
  it.each(
    caseRows(cases.command, {
      usage: {
        args: ['use', '--unexpected=private-value'],
        code: 1,
        stderr:
          'Usage:\n  youtube-mcp-server auth login [--client-file <path>]\n' +
          '  youtube-mcp-server auth use\n  youtube-mcp-server auth logout\n',
      },
      login: {
        args: ['login'],
        code: 1,
        stderr:
          'First-time Google login requires --client-file <path>. Specify the desktop app JSON file. [3212]\n',
      },
      logout: { args: ['logout'], code: 0, stderr: 'Logout completed.\n' },
    }),
  )('$name', async ({ data }) => {
    expect(await runAuth(data.args)).toEqual({
      code: data.code,
      signal: null,
      stdout: '',
      stderr: data.stderr,
      writes: [],
    })
  })

  it.each(
    caseRows(cases.selection, {
      second: {
        input: '2\n',
        code: 0,
        message: 'Selected YouTube channel "channel-b".\n',
        writes: [{ activeChannelId: 'channel-b' }],
      },
      eof: { input: '', code: 1, message: interrupted, writes: [] },
    } as const),
  )('$name', async ({ data }) => {
    expect(await runAuth(['use'], data.input)).toEqual({
      code: data.code,
      signal: null,
      stdout: '',
      stderr: menu + data.message,
      writes: data.writes,
    })
  })

  it.skipIf(process.platform === 'win32').each(
    caseRows(cases.interrupted, {
      sigint: { signal: 'SIGINT', code: 130 },
      sigterm: { signal: 'SIGTERM', code: 143 },
    } as const),
  )('$name', async ({ data }) => {
    expect(await runAuth(['use'], data.signal)).toEqual({
      code: data.code,
      signal: null,
      stdout: '',
      stderr: menu + interrupted,
      writes: [],
    })
  })
})
