import { setImmediate as nextTurn } from 'node:timers/promises'

import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createMcpServerLifecycle } from '#src/server/lifecycle'
import { caseTitle } from '#test/cases/helpers'
import { mcpServerLifecycleSuite } from '#test/cases/unit/server/lifecycle'

const cases = mcpServerLifecycleSuite.cases

/** 待機箇所への到達と解放を，テストから明示的に制御する． */
const createGate = () => {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

/** SDK の公開オブジェクトを使い，接続を開始せず終了操作だけを置き換える． */
const createServer = () => new McpServer({ name: 'lifecycle-test', version: '0.0.0' })

/** 到達済みの待機箇所が解放されるまで，終了 Promise が確定しないことを確認する． */
const expectPending = async (...promises: Promise<unknown>[]): Promise<void> => {
  const settlements = promises.map((promise) => {
    const settled = vi.fn()
    void promise.then(settled, settled)
    return settled
  })
  // ミリ秒数を決めて待たず，現在実行可能な microtask が完了する次のターンで確認する．
  await nextTurn()
  for (const settled of settlements) {
    expect(settled).not.toHaveBeenCalled()
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('MCP server lifecycle', () => {
  // 準正常：明示 close の再入と SDK の onclose が重なっても，一つの終了処理を共有する．
  it(caseTitle(cases.repeatedClose), async () => {
    const server = createServer()
    const closeStarted = createGate()
    const connectionClosed = createGate()
    const waitStarted = createGate()
    const toolsFinished = createGate()
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    let reentered: Promise<void> | undefined
    const close = vi.spyOn(server, 'close').mockImplementation(() => {
      reentered = server.close()
      server.server.onclose?.()
      closeStarted.release()
      return connectionClosed.promise
    })
    const waitForTools = vi.fn(() => {
      waitStarted.release()
      return toolsFinished.promise
    })
    lifecycle.track(server, waitForTools)

    const first = server.close()
    const second = server.close()
    const shutdown = lifecycle.close()
    try {
      expect(second).toBe(first)
      expect(lifecycle.close()).toBe(shutdown)
      await closeStarted.promise
      expect(reentered).toBe(first)
      expect(close).toHaveBeenCalledTimes(1)
      expect(waitForTools).not.toHaveBeenCalled()
      await expectPending(first, shutdown)

      connectionClosed.release()
      await waitStarted.promise
      await expectPending(first, shutdown)
      toolsFinished.release()
      await Promise.all([first, shutdown])

      expect(waitForTools).toHaveBeenCalledTimes(1)
      expect(server.close()).toBe(first)
      expect(lifecycle.close()).toBe(shutdown)
      expect(reportError).not.toHaveBeenCalled()
    } finally {
      connectionClosed.release()
      toolsFinished.release()
      await Promise.allSettled([first, shutdown])
    }
  })

  // 準正常：SDK が先に接続を閉じても，既存 hook と Tool の終了待機を維持する．
  it(caseTitle(cases.sdkCloseFirst), async () => {
    const server = createServer()
    const close = vi.spyOn(server, 'close').mockResolvedValue(undefined)
    const previousOnClose = vi.fn<() => void>()
    server.server.onclose = previousOnClose
    const waitStarted = createGate()
    const toolsFinished = createGate()
    const waitForTools = vi.fn(() => {
      waitStarted.release()
      return toolsFinished.promise
    })
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    lifecycle.track(server, waitForTools)

    server.server.onclose?.()
    const pending = server.close()
    const shutdown = lifecycle.close()
    try {
      expect(previousOnClose).toHaveBeenCalledTimes(1)
      expect(previousOnClose.mock.contexts[0]).toBe(server.server)
      await waitStarted.promise
      await expectPending(pending, shutdown)
      expect(close).not.toHaveBeenCalled()

      toolsFinished.release()
      await Promise.all([pending, shutdown])
      expect(waitForTools).toHaveBeenCalledTimes(1)
      expect(close).not.toHaveBeenCalled()
      expect(reportError).not.toHaveBeenCalled()
    } finally {
      toolsFinished.release()
      await Promise.allSettled([pending, shutdown])
    }
  })

  // 異常：接続の close が失敗しても，障害を記録して Tool の後始末を待つ．
  it(caseTitle(cases.closeFailure), async () => {
    const server = createServer()
    const error = new Error('connection close failed')
    const close = vi.spyOn(server, 'close').mockRejectedValue(error)
    const waitStarted = createGate()
    const toolsFinished = createGate()
    const waitForTools = vi.fn(() => {
      waitStarted.release()
      return toolsFinished.promise
    })
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    lifecycle.track(server, waitForTools)

    const shutdown = lifecycle.close()
    try {
      await waitStarted.promise
      expect(reportError).toHaveBeenCalledExactlyOnceWith(error)
      await expectPending(shutdown)
      toolsFinished.release()
      await expect(shutdown).resolves.toBeUndefined()
      expect(close).toHaveBeenCalledTimes(1)
      expect(waitForTools).toHaveBeenCalledTimes(1)
    } finally {
      toolsFinished.release()
      await Promise.allSettled([shutdown])
    }
  })

  // 異常：一つの Tool 待機が拒否されても，別インスタンスの待機を打ち切らない．
  it(caseTitle(cases.waitFailure), async () => {
    const failedServer = createServer()
    const waitingServer = createServer()
    const failedClose = vi.spyOn(failedServer, 'close').mockResolvedValue(undefined)
    const waitingClose = vi.spyOn(waitingServer, 'close').mockResolvedValue(undefined)
    const error = new Error('tool cleanup failed')
    const failedWait = vi.fn<() => Promise<void>>().mockRejectedValue(error)
    const waitStarted = createGate()
    const toolsFinished = createGate()
    const waitingWait = vi.fn(() => {
      waitStarted.release()
      return toolsFinished.promise
    })
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    lifecycle.track(failedServer, failedWait)
    lifecycle.track(waitingServer, waitingWait)

    const shutdown = lifecycle.close()
    try {
      await Promise.all([failedServer.close(), waitStarted.promise])
      expect(reportError).toHaveBeenCalledExactlyOnceWith(error)
      await expectPending(shutdown)
      toolsFinished.release()
      await expect(shutdown).resolves.toBeUndefined()
      expect(failedClose).toHaveBeenCalledTimes(1)
      expect(waitingClose).toHaveBeenCalledTimes(1)
      expect(failedWait).toHaveBeenCalledTimes(1)
      expect(waitingWait).toHaveBeenCalledTimes(1)
    } finally {
      toolsFinished.release()
      await Promise.allSettled([shutdown])
    }
  })

  // 正常：全インスタンスの終了を開始し，最後の Tool が終わるまで全体を終了しない．
  it(caseTitle(cases.multipleServers), async () => {
    const firstServer = createServer()
    const secondServer = createServer()
    const firstClose = vi.spyOn(firstServer, 'close').mockResolvedValue(undefined)
    const secondClose = vi.spyOn(secondServer, 'close').mockResolvedValue(undefined)
    const firstWaitStarted = createGate()
    const secondWaitStarted = createGate()
    const firstToolsFinished = createGate()
    const secondToolsFinished = createGate()
    const firstWait = vi.fn(() => {
      firstWaitStarted.release()
      return firstToolsFinished.promise
    })
    const secondWait = vi.fn(() => {
      secondWaitStarted.release()
      return secondToolsFinished.promise
    })
    const lifecycle = createMcpServerLifecycle(vi.fn())
    lifecycle.track(firstServer, firstWait)
    lifecycle.track(secondServer, secondWait)

    const shutdown = lifecycle.close()
    try {
      await Promise.all([firstWaitStarted.promise, secondWaitStarted.promise])
      expect(firstClose).toHaveBeenCalledTimes(1)
      expect(secondClose).toHaveBeenCalledTimes(1)
      await expectPending(shutdown)

      firstToolsFinished.release()
      await firstServer.close()
      await expectPending(shutdown)
      secondToolsFinished.release()
      await shutdown
      expect(firstWait).toHaveBeenCalledTimes(1)
      expect(secondWait).toHaveBeenCalledTimes(1)
    } finally {
      firstToolsFinished.release()
      secondToolsFinished.release()
      await Promise.allSettled([shutdown])
    }
  })

  // 正常：単一インスタンスの終了では，全体停止や別インスタンスの終了を始めない．
  it(caseTitle(cases.individualClose), async () => {
    const firstServer = createServer()
    const secondServer = createServer()
    const firstClose = vi.spyOn(firstServer, 'close').mockResolvedValue(undefined)
    const secondClose = vi.spyOn(secondServer, 'close').mockResolvedValue(undefined)
    const firstWait = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const secondWait = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const lifecycle = createMcpServerLifecycle(vi.fn())
    lifecycle.track(firstServer, firstWait)
    lifecycle.track(secondServer, secondWait)

    try {
      await firstServer.close()
      expect(lifecycle.stopping).toBe(false)
      expect(firstClose).toHaveBeenCalledTimes(1)
      expect(firstWait).toHaveBeenCalledTimes(1)
      expect(secondClose).not.toHaveBeenCalled()
      expect(secondWait).not.toHaveBeenCalled()

      const nextServer = createServer()
      const nextWait = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
      expect(() => lifecycle.track(nextServer, nextWait)).not.toThrow()
      await lifecycle.close()
      expect(secondClose).toHaveBeenCalledTimes(1)
      expect(secondWait).toHaveBeenCalledTimes(1)
      expect(nextWait).toHaveBeenCalledTimes(1)
    } finally {
      await lifecycle.close()
    }
  })

  // 異常：全体停止は同期的に新規登録を拒否し，拒否したサーバーを変更しない．
  it(caseTitle(cases.stoppingRejectsRegistration), async () => {
    const lifecycle = createMcpServerLifecycle(vi.fn())
    const server = createServer()
    const originalClose = vi.spyOn(server, 'close')
    const waitForTools = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    expect(lifecycle.stopping).toBe(false)

    const shutdown = lifecycle.close()
    expect(lifecycle.stopping).toBe(true)
    expect(() => lifecycle.track(server, waitForTools)).toThrow(
      'Cannot track an MCP server during shutdown.',
    )
    expect(server).toHaveProperty('close', originalClose)
    expect(server.server.onclose).toBeUndefined()
    await expect(shutdown).resolves.toBeUndefined()
    expect(lifecycle.close()).toBe(shutdown)
    expect(waitForTools).not.toHaveBeenCalled()
  })

  // 異常：既存 onclose hook が例外を投げても，Tool の待機登録を必ず進める．
  it(caseTitle(cases.throwingCloseHook), async () => {
    const server = createServer()
    const close = vi.spyOn(server, 'close').mockResolvedValue(undefined)
    const error = new Error('previous close hook failed')
    const previousOnClose = vi.fn(() => {
      throw error
    })
    server.server.onclose = previousOnClose
    const waitStarted = createGate()
    const toolsFinished = createGate()
    const waitForTools = vi.fn(() => {
      waitStarted.release()
      return toolsFinished.promise
    })
    const lifecycle = createMcpServerLifecycle(vi.fn())
    lifecycle.track(server, waitForTools)

    expect(() => server.server.onclose?.()).toThrow(error)
    const shutdown = lifecycle.close()
    try {
      await waitStarted.promise
      expect(previousOnClose).toHaveBeenCalledTimes(1)
      expect(previousOnClose.mock.contexts[0]).toBe(server.server)
      expect(close).not.toHaveBeenCalled()
      await expectPending(shutdown)
      toolsFinished.release()
      await shutdown
      expect(waitForTools).toHaveBeenCalledTimes(1)
    } finally {
      toolsFinished.release()
      await Promise.allSettled([shutdown])
    }
  })

  // 準正常：Tool の後始末まで完了したインスタンスを，全体停止時に再処理しない．
  it(caseTitle(cases.completedServerRemoved), async () => {
    const server = createServer()
    const close = vi.spyOn(server, 'close').mockResolvedValue(undefined)
    const waitForTools = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const lifecycle = createMcpServerLifecycle(vi.fn())
    lifecycle.track(server, waitForTools)
    await server.close()

    // 終了済みサーバーへ再度 dispatch する誤りを，close 自身の重複防止に隠させない．
    const closeAgain = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    server.close = closeAgain
    await lifecycle.close()

    expect(close).toHaveBeenCalledTimes(1)
    expect(waitForTools).toHaveBeenCalledTimes(1)
    expect(closeAgain).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cleanupAfterConnectionClose), async () => {
    const server = createServer()
    const waitForTools = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    lifecycle.track(server, waitForTools)
    const cleanup = createGate()
    lifecycle.trackCleanup(cleanup.promise)
    const instanceClosed = vi.fn()

    try {
      const closing = server.close().then(instanceClosed)
      await nextTurn()
      expect(waitForTools).toHaveBeenCalledTimes(1)
      expect(instanceClosed).toHaveBeenCalledTimes(1)
      await closing
      expect(lifecycle.stopping).toBe(false)

      const shutdown = lifecycle.close()
      await expectPending(shutdown)
      cleanup.release()
      await expect(shutdown).resolves.toBeUndefined()
      expect(reportError).not.toHaveBeenCalled()
    } finally {
      cleanup.release()
      await lifecycle.close()
    }
  })

  it(caseTitle(cases.cleanupRegisteredDuringShutdown), async () => {
    const server = createServer()
    const waitStarted = createGate()
    const toolFinished = createGate()
    const cleanup = createGate()
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    lifecycle.track(server, () => {
      waitStarted.release()
      return toolFinished.promise
    })

    const shutdown = lifecycle.close()
    try {
      await waitStarted.promise
      expect(lifecycle.stopping).toBe(true)
      lifecycle.trackCleanup(cleanup.promise)
      toolFinished.release()
      await server.close()
      await expectPending(shutdown)

      cleanup.release()
      await expect(shutdown).resolves.toBeUndefined()
      expect(reportError).not.toHaveBeenCalled()
    } finally {
      cleanup.release()
      toolFinished.release()
      await shutdown
    }
  })

  it(caseTitle(cases.cleanupRejectedBeforeShutdown), async () => {
    const error = new Error('background cleanup failed')
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    lifecycle.trackCleanup(Promise.reject(error))

    // テスト側で catch を付けず，未処理の拒否は Vitest にも検出させる．
    await nextTurn()
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error)
    expect(reportError.mock.calls[0]?.[0]).toBe(error)
    await expect(lifecycle.close()).resolves.toBeUndefined()
    expect(reportError).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.cleanupRejectedDuringShutdown), async () => {
    const first = createGate()
    const second = createGate()
    const error = new Error('first cleanup failed')
    const reportError = vi.fn()
    const lifecycle = createMcpServerLifecycle(reportError)
    lifecycle.trackCleanup(
      first.promise.then(() => {
        throw error
      }),
    )
    lifecycle.trackCleanup(second.promise)

    const shutdown = lifecycle.close()
    try {
      await expectPending(shutdown)
      first.release()
      await expectPending(shutdown)
      expect(reportError).toHaveBeenCalledExactlyOnceWith(error)
      expect(reportError.mock.calls[0]?.[0]).toBe(error)
      expect(lifecycle.close()).toBe(shutdown)

      second.release()
      await expect(shutdown).resolves.toBeUndefined()
      expect(reportError).toHaveBeenCalledTimes(1)
    } finally {
      first.release()
      second.release()
      await shutdown
    }
  })
})
