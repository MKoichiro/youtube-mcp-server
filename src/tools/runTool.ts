import type { CallToolResult } from '@modelcontextprotocol/server'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger, withLogContext } from '#src/logging/index'
import type { Result } from '#src/result/index'

/**
 * Tool 固有の処理．通常の成功・失敗を Result で返し，要求の中止は Promise の拒否で伝える．
 *
 * @remarks
 * 成功時の data は，MCP 応答の structuredContent と JSON テキストにそのまま使う．
 *
 * @param requestSignal - runTool が受け取った，要求の中止を知らせる signal．
 */
export type ToolHandler = (requestSignal: AbortSignal) => Promise<Result<unknown>>

/**
 * 1 回の Tool 実行を，中止の確認・ログ・MCP 応答への変換で包む関数．
 *
 * @remarks
 * 開始前に要求の中止を確認し，中止済みなら handler を呼ばず，ログも記録しない．
 * 開始後は withLogContext で要求ごとのログコンテキストを設定し，handler へ同じ requestSignal を渡す．
 *
 * handler の成功は，data を structuredContent と JSON テキストに含めた成功応答にする．
 * JSON テキストの生成まで成功してから，成功応答を確定する．
 * handler の失敗は，元の AppError の公開メッセージとコードだけを含む失敗応答にする．
 * handler が投げた例外と拒否は，JSON テキスト生成中の例外も含めて捕捉し，
 * UNEXPECTED_ERROR の cause に保持する．
 *
 * 要求の中止は UNEXPECTED_ERROR に変換せず，Promise の拒否として SDK まで伝播させる．
 * handler の待機中に中止された場合は，handler の結果や例外より中止を優先する．
 * キャンセル済み要求への応答を送信しない処理は SDK が担当する．
 *
 * 開始は debug，完了は成功時に info，失敗時に AppError.level で一度記録する．
 * 中止時は info で outcome: cancelled を一度記録する．
 * 完了ログには経過時間を付け，Tool の入出力と中止理由をログ項目として渡さない．
 * 実際に記録する診断情報の選択は logger が担当する．
 *
 * @param toolName - ログコンテキストに付ける Tool の名前．
 * @param requestSignal - 要求の中止を知らせる signal．MCP の実行経路では SDK から渡す．
 * @param handler - Tool 固有の処理．
 * @returns 通常の完了では，成功または失敗の MCP 応答で解決する Promise．
 * @throws 要求の中止を確認した場合，requestSignal.reason で Promise が拒否される．
 */
export type RunTool = (
  toolName: string,
  requestSignal: AbortSignal,
  handler: ToolHandler,
) => Promise<CallToolResult>

/** {@link createToolRunner} が返す，Tool の実行関数と終了待ちの関数． */
export interface ToolRunner {
  /** Tool を 1 回実行する．同じ runner で始めた実行は，すべて終了待ちの対象になる． */
  readonly runTool: RunTool
  /** 呼び出した時点で実行中の Tool が，成功・失敗にかかわらずすべて終了するまで待つ． */
  readonly waitForTools: () => Promise<void>
}

/**
 * ログコンテキストの中で handler を 1 回実行し，結果を MCP 応答へ変換する．
 * 開始前の中止の確認と追跡は，runTool が行う．
 */
const executeTool = (
  toolName: string,
  requestSignal: AbortSignal,
  handler: ToolHandler,
): Promise<CallToolResult> =>
  withLogContext(toolName, async (): Promise<CallToolResult> => {
    const startedAt = performance.now()
    logger.debug('tool.started')

    /** 元のエラーを完了ログへ渡し，公開用の失敗応答を作る． */
    const completeFailure = (error: AppError): CallToolResult => {
      logger[error.level]('tool.completed', {
        outcome: 'failure',
        durationMs: performance.now() - startedAt,
        error,
      })

      return {
        isError: true,
        content: [{ type: 'text', text: `${error.message} [${error.code}]` }],
      }
    }

    let toolResult: CallToolResult
    try {
      const result = await handler(requestSignal)
      requestSignal.throwIfAborted() // 待機中に中止されていれば，結果を応答に使わない．

      if (!result.ok) {
        return completeFailure(result.error)
      }

      // JSON テキスト生成まで成功してから，成功応答を確定する．
      toolResult = {
        isError: false,
        structuredContent: result.data,
        content: [{ type: 'text', text: JSON.stringify(result.data) }],
      }
    } catch (cause) {
      if (requestSignal.aborted) {
        logger.info('tool.completed', {
          outcome: 'cancelled',
          durationMs: performance.now() - startedAt,
        })

        requestSignal.throwIfAborted()
      }

      return completeFailure(new AppError(EN.UNEXPECTED_ERROR, { cause }))
    }

    logger.info('tool.completed', {
      outcome: 'success',
      durationMs: performance.now() - startedAt,
    })
    return toolResult
  })

/**
 * Tool の実行関数と，実行中の Tool の終了を待つ関数を作る．
 *
 * @remarks
 * MCP サーバーのインスタンスごとに一度呼び，返した runTool を全 Tool の登録で共有する．
 * runTool で始めた実行を追跡し，終了した実行は追跡対象から取り除く．
 * waitForTools は，呼び出した時点で実行中の Tool だけを待ち，その後に始まった実行は待たない．
 * 別の runner で始めた実行も待たない．
 * 中止通知や終了期限の管理は行わない．
 *
 * @returns 実行関数 runTool と，終了待ちの関数 waitForTools．
 */
export const createToolRunner = (): ToolRunner => {
  const pendingCalls = new Set<Promise<CallToolResult>>()

  const runTool: RunTool = async (toolName, requestSignal, handler) => {
    // 接続終了などで中止済みなら，新たな処理を始めない．
    requestSignal.throwIfAborted()

    const pending = executeTool(toolName, requestSignal, handler)
    pendingCalls.add(pending)

    try {
      return await pending
    } finally {
      pendingCalls.delete(pending)
    }
  }

  return {
    runTool,
    waitForTools: async (): Promise<void> => {
      await Promise.allSettled(pendingCalls)
    },
  }
}
