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
 * 端末から指定された認証操作をこの環境の保管庫で実行する．
 *
 * @param command - 引数解析で確定した login，use，logout のいずれか．
 * @param signal - 端末からの中断を，選んだ認証処理が完了するまで伝えるシグナル．
 * @returns 成功時は端末に表示する完了メッセージ．認証・保管庫の失敗時は検出元の AppError を返す．
 * @throws チャンネル選択の端末入出力などで発生した予期しない例外．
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
