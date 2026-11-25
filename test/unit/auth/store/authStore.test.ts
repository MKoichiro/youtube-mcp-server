import { describe, expectTypeOf, it } from 'vitest'

import type {
  AuthStore,
  ReadAuthStoreRecord,
  WithAuthStoreWriteLock,
  WriteAuthStoreRecord,
} from '#src/auth/store/authStore'
import type { Result } from '#src/result/index'
import { caseTitle } from '#test/cases/helpers'
import { authStoreSuite } from '#test/cases/unit/auth/store/authStore'

const cases = authStoreSuite.cases
type LockedOperation = Parameters<WithAuthStoreWriteLock>[0]

describe('AuthStore', () => {
  it(caseTitle(cases.records), () => {
    expectTypeOf<ReadAuthStoreRecord>().toEqualTypeOf<() => Promise<Result<string | null>>>()
    expectTypeOf<WriteAuthStoreRecord>().toEqualTypeOf<(text: string) => Promise<Result<void>>>()
    expectTypeOf<AuthStore>().toEqualTypeOf<{
      readonly readRecord: ReadAuthStoreRecord
      readonly withWriteLock: WithAuthStoreWriteLock
    }>()
  })

  it(caseTitle(cases.lock), () => {
    expectTypeOf<LockedOperation>().toEqualTypeOf<
      (readRecord: ReadAuthStoreRecord, writeRecord: WriteAuthStoreRecord) => Promise<Result<void>>
    >()
    expectTypeOf<WithAuthStoreWriteLock>().toEqualTypeOf<
      (operation: LockedOperation) => Promise<Result<void>>
    >()
  })

  it(caseTitle(cases.legacyFailures), () => {
    type LegacyFailure<Reason extends string> = Promise<{
      readonly ok: false
      readonly error: Reason
    }>

    expectTypeOf<LegacyFailure<'locked'>>().not.toExtend<ReturnType<ReadAuthStoreRecord>>()
    expectTypeOf<LegacyFailure<'unavailable'>>().not.toExtend<ReturnType<WriteAuthStoreRecord>>()
    expectTypeOf<LegacyFailure<'registration-changed'>>().not.toExtend<
      ReturnType<LockedOperation>
    >()
  })
})
