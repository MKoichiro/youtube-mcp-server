import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const mcpServerLifecycleSuite = {
  testFile: 'test/unit/server/lifecycle.test.ts',
  cases: {
    repeatedClose: {
      id: 'unit.mcpServerLifecycle.repeatedClose',
      title: 'shares one completion across repeated and reentrant close calls',
      condition:
        'Explicit instance close calls overlap with global shutdown, synchronous close reentry, and an SDK onclose notification; connection and tool completion are separately gated.',
      expectedResult:
        'Returns the same instance and global promises on repeated calls, invokes the original close and tool wait once, and waits for connection closure before tool cleanup completes.',
    },
    sdkCloseFirst: {
      id: 'unit.mcpServerLifecycle.sdkCloseFirst',
      title: 'tracks tool cleanup when the SDK closes the connection first',
      condition:
        'The SDK onclose hook runs before explicit instance and global close while tool cleanup remains pending.',
      expectedResult:
        'Preserves the existing hook and its receiver, waits for tools once, and never calls the original connection close again.',
    },
    closeFailure: {
      id: 'unit.mcpServerLifecycle.closeFailure',
      title: 'continues tool cleanup after connection close fails',
      condition:
        'The original server close rejects while the tool cleanup promise is still pending.',
      expectedResult:
        'Reports the original error once, waits for tool cleanup, and resolves global shutdown after cleanup completes.',
    },
    waitFailure: {
      id: 'unit.mcpServerLifecycle.waitFailure',
      title: 'waits for other servers after one tool cleanup rejects',
      condition:
        'One server rejects its tool cleanup promise while another server has not completed cleanup.',
      expectedResult:
        'Reports the cleanup error once, closes each server once, and resolves global shutdown only after the other server finishes.',
    },
    multipleServers: {
      id: 'unit.mcpServerLifecycle.multipleServers',
      title: 'starts cleanup for every server and waits for the final completion',
      condition: 'Two tracked servers have independently gated tool cleanup promises.',
      expectedResult:
        'Starts both connection closures and tool waits without serial blocking, and keeps shutdown pending after only the first server completes.',
    },
    individualClose: {
      id: 'unit.mcpServerLifecycle.individualClose',
      title: 'isolates one server close from other servers and global shutdown',
      condition:
        'One tracked server closes while another remains active and a new server is registered.',
      expectedResult:
        'Keeps stopping false, leaves the other server untouched, accepts the new server, and closes the remaining servers during later global shutdown.',
    },
    stoppingRejectsRegistration: {
      id: 'unit.mcpServerLifecycle.stoppingRejectsRegistration',
      title: 'rejects new registrations synchronously when shutdown begins',
      condition:
        'Global shutdown starts without tracked servers, and track is called before awaiting shutdown.',
      expectedResult:
        'Sets stopping immediately, rejects registration without replacing the new server callbacks, resolves the empty shutdown, and reuses its promise.',
    },
    throwingCloseHook: {
      id: 'unit.mcpServerLifecycle.throwingCloseHook',
      title: 'registers tool cleanup even when an existing onclose hook throws',
      condition: 'The previous SDK close hook throws while tool cleanup remains pending.',
      expectedResult:
        'Propagates the hook error, preserves its receiver, registers and waits for tool cleanup, and does not close the already closed connection again.',
    },
    completedServerRemoved: {
      id: 'unit.mcpServerLifecycle.completedServerRemoved',
      title: 'does not dispatch close again to a fully cleaned up server',
      condition:
        'An instance finishes both connection closure and tool cleanup before global shutdown.',
      expectedResult:
        'Removes the completed instance from shutdown targets and invokes neither its replacement close callback nor its tool cleanup again.',
    },
  },
} as const satisfies CaseSuite
