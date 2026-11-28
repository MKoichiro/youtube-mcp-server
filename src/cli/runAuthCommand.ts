import { runChannelSelection } from '#src/auth/channelSelection/runChannelSelection'
import { runChannelLogin } from '#src/auth/login/runChannelLogin'
import { runChannelLogout } from '#src/auth/logout/runChannelLogout'
import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { type Result, success } from '#src/result/index'

import {
  chooseChannelInTerminal,
  formatTerminalChannel,
  quoteChannelField,
  writeAuthTerminal,
} from './authTerminal.ts'
import type { CliCommand } from './parseCliArgs.ts'

/**
 * Runs the requested terminal authentication action against the local store.
 *
 * @param command - The parsed login, use, or logout action.
 * @param signal - Signal that carries terminal cancellation through completion of the selected action.
 * @returns A confirmation message on success or the original AppError from authentication or storage.
 * @throws Propagates unexpected exceptions, including terminal I/O errors during channel selection.
 */
export const runAuthCommand = async (
  command: Exclude<CliCommand, { kind: 'server' }>,
  signal: AbortSignal,
): Promise<Result<string>> => {
  const store = resolveAuthStore()
  if (!store.ok) {
    return store
  }

  switch (command.kind) {
    case 'login': {
      const login = await runChannelLogin(store.data, {
        ...(command.clientFilePath === undefined ? {} : { clientFilePath: command.clientFilePath }),
        showAuthorizationUrl: (url) => {
          writeAuthTerminal(`Open this URL in a browser on this computer:\n${url}\n`)
        },
        signal,
      })
      return login.ok
        ? success(`Connected YouTube channel ${formatTerminalChannel(login.data)}.`)
        : login
    }
    case 'use': {
      const selected = await runChannelSelection(store.data, {
        chooseChannel: chooseChannelInTerminal,
        signal,
      })
      return selected.ok
        ? success(`Selected YouTube channel ${quoteChannelField(selected.data)}.`)
        : selected
    }
    case 'logout': {
      const logout = await runChannelLogout(store.data, signal)
      return logout.ok ? success('Logout completed.') : logout
    }
  }
}
