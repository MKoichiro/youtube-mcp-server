import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'

import type { ChannelChoice } from '#src/auth/channelSelection/buildChannelChoices'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Writes interactive authentication prompts to stderr and propagates synchronous write errors.
 *
 * @param text - Prompt or status text to write verbatim.
 * @returns No value.
 * @throws Propagates errors writing to stderr.
 */
export const writeAuthTerminal = (text: string): void => writeFileSync(process.stderr.fd, text)

/**
 * Quotes an external name or ID on one line, escaping terminal control characters.
 *
 * @param value - External field to display.
 * @returns A quoted string safe to display on a single terminal line.
 */
export const quoteChannelField = (value: string): string =>
  JSON.stringify(value).replace(
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )

/**
 * Formats the available name and channel ID consistently in login confirmations and choice lists.
 *
 * @param channel - Channel ID and display name, which may be null.
 * @returns A display label containing the name or its placeholder and the quoted ID.
 */
export const formatTerminalChannel = (
  channel: Pick<ChannelChoice, 'channelId' | 'displayName'>,
): string => {
  const name =
    channel.displayName === null ? '(name unavailable)' : quoteChannelField(channel.displayName)
  return `${name} [${quoteChannelField(channel.channelId)}]`
}

/**
 * Lists channels in registration order and returns the ID corresponding to the selected number.
 *
 * @param choices - One or more registered candidates verified by the channel selection step.
 * @param signal - Signal that interrupts pending input when the command is cancelled.
 * @param input - Stream supplying the selection number. Defaults to stdin.
 * @param write - Writer for choices and prompts. Defaults to the authentication CLI output.
 * @returns The chosen ID, or error 3230 if input ends or is interrupted before selection.
 * @throws When the candidate list is empty or terminal input or output fails.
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

  // Let the terminal handle line editing and deliver Ctrl+C as a process signal.
  const lines = createInterface({ input, terminal: false, crlfDelay: Infinity, signal })
  /**
   * Closes the line reader when the input stream closes.
   *
   * @returns No value.
   */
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
