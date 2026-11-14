import { setImmediate as nextTurn } from 'node:timers/promises'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import { logger, withLogContext } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { createToolRunner, type ToolHandler } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runToolSuite } from '#test/cases/unit/tools/runTool'

const cases = runToolSuite.cases

// ログの記録先だけを mock にし，withLogContext は実物を呼んだうえで呼び出しを記録する．
vi.mock('#src/logging/index', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#src/logging/index')>()
  return {
    ...actual,
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    withLogContext: vi.fn(actual.withLogContext),
  }
})

const toolName = 'example-tool'
const data = [{ videoId: 'abcdefghijk', title: 'Example' }]
const reason = 'private-cancellation-reason'
const unexpectedErrorText = 'An unexpected error occurred while processing the request. [9001]'
const unexpectedCause = new Error('Private handler details')

/** 想定外の例外を，拒否された Promise として返す handler． */
const rejectingHandler: ToolHandler = () => Promise.reject(unexpectedCause)

/** 想定外の例外を，Promise を返す前に同期的に投げる handler． */
const throwingHandler: ToolHandler = () => {
  throw unexpectedCause
}

/** handler の結果を，テストから明示的に確定させる． */
const createDeferred = () => {
  let resolve!: (result: Result<unknown>) => void
  const promise = new Promise<Result<unknown>>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

/** 中止されるまで待ち，中止を知ると別の Error で拒否する handler． */
const waitUntilAborted: ToolHandler = (requestSignal) =>
  new Promise((_resolve, reject) => {
    requestSignal.addEventListener('abort', () => reject(new Error('private-handler-rejection')), {
      once: true,
    })
  })

/** 現在実行可能な microtask が終わる次のターンで，Promise が確定していないことを確認する． */
const expectPending = async (...promises: Promise<unknown>[]): Promise<void> => {
  const settlements = promises.map((promise) => {
    const settled = vi.fn()
    void promise.then(settled, settled)
    return settled
  })
  await nextTurn()
  for (const settled of settlements) {
    expect(settled).not.toHaveBeenCalled()
  }
}

/** 中止は一度だけ info で記録し，エラーや理由をログ項目へ渡さない． */
const expectCancelled = (): void => {
  expect(vi.mocked(logger.debug).mock.calls).toEqual([['tool.started']])
  expect(vi.mocked(logger.info).mock.calls).toEqual([
    [
      'tool.completed',
      {
        outcome: 'cancelled',
        durationMs: expect.any(Number) as unknown,
      },
    ],
  ])
  expect(logger.warn).not.toHaveBeenCalled()
  expect(logger.error).not.toHaveBeenCalled()
}

beforeEach(() => {
  // withLogContext の実装は残し，記録だけを消す．
  vi.clearAllMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('runTool', () => {
  // 正常：handler の成功を，構造化データと JSON テキストの両方で返す．
  it(caseTitle(cases.successResult), async () => {
    const controller = new AbortController()
    const handler = vi.fn<ToolHandler>().mockResolvedValue(success(data))
    const { runTool } = createToolRunner()

    const result = await runTool(toolName, controller.signal, handler)

    expect(result).toEqual({
      isError: false,
      structuredContent: data,
      content: [{ type: 'text', text: JSON.stringify(data) }],
    })
    expect(result.structuredContent).toBe(data)
    expect(handler).toHaveBeenCalledOnce()
    expect(handler.mock.calls[0]?.[0]).toBe(controller.signal)
    expect(withLogContext).toHaveBeenCalledExactlyOnceWith(toolName, expect.any(Function))
    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  // 異常：handler の失敗を，公開用の説明とコードだけの失敗応答にし，分類の重大度で記録する．
  it(caseTitle(cases.failureResult), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    const failed: Result<unknown> = { ok: false, error }
    const { runTool } = createToolRunner()

    const result = await runTool(toolName, new AbortController().signal, () =>
      Promise.resolve(failed),
    )

    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'Failed to complete the YouTube API request. [3002]' }],
    })
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      error,
    })
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error).toBe(error)
    expect(logger.info).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  // 異常：handler の想定外の例外は，内部情報を応答へ出さず，元の例外をログへ渡す．
  it.each(
    caseRows(cases.unexpectedError, {
      rejection: rejectingHandler,
      synchronousThrow: throwingHandler,
    }),
  )('$name', async ({ data: handler }) => {
    const { runTool } = createToolRunner()

    const result = await runTool(toolName, new AbortController().signal, handler)

    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: unexpectedErrorText }],
    })
    expect(logger.error).toHaveBeenCalledOnce()
    const fields = vi.mocked(logger.error).mock.calls[0]?.[1]
    expect(fields).toMatchObject({
      outcome: 'failure',
      error: { name: 'UNEXPECTED_ERROR', code: 9001 },
    })
    expect(fields?.error?.cause).toBe(unexpectedCause)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // 異常：JSON テキスト生成までが成功の条件であり，直列化できなければ失敗を一度だけ返す．
  it(caseTitle(cases.jsonSerializationFailure), async () => {
    const cause = new Error('Private serialization details')
    const unserializable = {
      toJSON: () => {
        throw cause
      },
    }
    const { runTool } = createToolRunner()

    const result = await runTool(toolName, new AbortController().signal, () =>
      Promise.resolve(success(unserializable)),
    )

    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: unexpectedErrorText }],
    })
    expect(logger.error).toHaveBeenCalledOnce()
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // 計測：開始・完了を一回ずつ記録し，結果と経過時間以外の項目をログ引数へ追加しない．
  it(caseTitle(cases.timingAndLifecycle), async () => {
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(125)
    const { runTool } = createToolRunner()

    await runTool(toolName, new AbortController().signal, () => Promise.resolve(success(data)))

    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'success',
      durationMs: 25,
    })
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  // 中止：開始前に中止済みなら，handler を呼ばず，ログも記録しない．
  it(caseTitle(cases.preCancelled), async () => {
    const controller = new AbortController()
    controller.abort(reason)
    const handler = vi.fn<ToolHandler>()
    const { runTool } = createToolRunner()

    await expect(runTool(toolName, controller.signal, handler)).rejects.toBe(reason)

    expect(handler).not.toHaveBeenCalled()
    expect(withLogContext).not.toHaveBeenCalled()
    for (const method of Object.values(logger)) {
      expect(method).not.toHaveBeenCalled()
    }
  })

  // 中止：handler の待機中に中止された場合は，handler の例外より中止を優先する．
  it(caseTitle(cases.pendingHandler), async () => {
    const controller = new AbortController()
    const { runTool } = createToolRunner()
    const pending = runTool(toolName, controller.signal, waitUntilAborted)
    const rejected = expect(pending).rejects.toBe(reason)

    controller.abort(reason)

    await rejected
    expectCancelled()
  })

  // 中止：handler の完了後に中止を確認した場合は，結果を捨てて中止を伝える．
  it(caseTitle(cases.completedHandler), async () => {
    const controller = new AbortController()
    const { runTool } = createToolRunner()

    await expect(
      runTool(toolName, controller.signal, () => {
        controller.abort(reason)
        return Promise.resolve(success(data))
      }),
    ).rejects.toBe(reason)

    expectCancelled()
  })

  // 終了待ち：実行中の呼び出しが，成功・中止のどちらで終わっても，すべて終わるまで待つ．
  it(caseTitle(cases.waitForRunningCalls), async () => {
    const { runTool, waitForTools } = createToolRunner()
    const succeeding = createDeferred()
    const controller = new AbortController()
    const succeeded = runTool(toolName, new AbortController().signal, () => succeeding.promise)
    const cancelled = runTool(toolName, controller.signal, waitUntilAborted)
    const rejected = expect(cancelled).rejects.toBe(reason)

    const waiting = waitForTools()
    await expectPending(waiting)

    succeeding.resolve(success(data))
    await expect(succeeded).resolves.toMatchObject({ isError: false })
    await expectPending(waiting)

    controller.abort(reason)
    await rejected
    await expect(waiting).resolves.toBeUndefined()
  })

  // 終了待ち：呼び出した時点の，同じ runner の実行だけを待つ．
  it(caseTitle(cases.waitScope), async () => {
    const runner = createToolRunner()
    const otherRunner = createToolRunner()
    const first = createDeferred()
    const later = createDeferred()
    const other = createDeferred()
    const signal = new AbortController().signal

    const firstCall = runner.runTool(toolName, signal, () => first.promise)
    const otherCall = otherRunner.runTool(toolName, signal, () => other.promise)
    const waiting = runner.waitForTools()
    const laterCall = runner.runTool(toolName, signal, () => later.promise)

    first.resolve(success(data))
    await expect(waiting).resolves.toBeUndefined()
    await expect(firstCall).resolves.toMatchObject({ isError: false })
    await expectPending(laterCall, otherCall)

    // 残りの実行を終え，テストの外へ未完了の Promise を残さない．
    later.resolve(success(data))
    other.resolve(success(data))
    await Promise.all([laterCall, otherCall])
  })
})
