import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'

import type { ChannelChoice } from '#src/auth/channelSelection/buildChannelChoices'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/** 認証 CLI の対話用テキストを stderr に書く．書き込み失敗は呼び出した箇所に同期的に伝える． */
export const writeAuthTerminal = (text: string): void => writeFileSync(process.stderr.fd, text)

/** 外部から得た表示名や ID を，制御文字が端末で実行されない 1 行の引用文字列にする． */
export const quoteChannelField = (value: string): string =>
  JSON.stringify(value).replace(
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )

/** ログイン完了時と候補一覧で，名前の取得可否とチャンネル ID を同じ形式で表示する． */
export const formatTerminalChannel = (
  channel: Pick<ChannelChoice, 'channelId' | 'displayName'>,
): string => {
  const name =
    channel.displayName === null ? '(name unavailable)' : quoteChannelField(channel.displayName)
  return `${name} [${quoteChannelField(channel.channelId)}]`
}

/**
 * 登録順に候補を示し，端末で選んだ番号に対応する元のチャンネル ID を返す．
 *
 * @param choices - 使用先の選択処理が確認した，1 件以上の登録候補．
 * @param signal - 実行中のコマンドに届いた中断を入力待ちにも伝えるシグナル．
 * @param input - 番号を読む入力ストリーム．既定は標準入力．
 * @param write - 候補・入力案内の表示先．既定は認証 CLI の対話出力．
 * @returns 選択した ID．選択前の入力終了または中断は 3230．
 * @throws 候補が空の場合，または端末の入出力に失敗した場合．
 */
export const chooseChannelInTerminal = async (
  choices: readonly ChannelChoice[],
  signal: AbortSignal,
  input: Readable = process.stdin,
  write: (text: string) => void = writeAuthTerminal,
): Promise<Result<string>> => {
  if (signal.aborted || input.destroyed || input.readableEnded) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }
  if (choices.length === 0) {
    throw new RangeError('Expected at least one channel choice.')
  }

  // 行編集は端末に任せ，Ctrl+C はプロセスの中断シグナルとして扱う．
  const lines = createInterface({ input, terminal: false, crlfDelay: Infinity, signal })
  const close = () => lines.close()
  input.once('close', close)
  try {
    const answers = lines[Symbol.asyncIterator]()
    const menu = choices.map((choice, index) => {
      const active = choice.isActive ? ' [active]' : ''
      return `${index + 1}. ${formatTerminalChannel(choice)}${active}`
    })
    const prompt = `Select a channel (1-${choices.length}): `
    write(`${menu.join('\n')}\n${prompt}`)
    for await (const line of answers) {
      if (signal.aborted) {
        break
      }
      const number = line.trim()
      const choice = /^[1-9]\d*$/u.test(number) ? choices[Number(number) - 1] : undefined
      if (choice !== undefined) {
        return success(choice.channelId)
      }
      write(`Invalid selection. ${prompt}`)
    }
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  } finally {
    input.off('close', close)
    lines.close()
  }
}
