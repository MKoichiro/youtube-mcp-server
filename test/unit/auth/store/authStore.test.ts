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
type LockedOperation<T> = (
  readRecord: ReadAuthStoreRecord,
  writeRecord: WriteAuthStoreRecord,
) => Promise<Result<T>>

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
    expectTypeOf<WithAuthStoreWriteLock>().toEqualTypeOf<
      <T>(operation: LockedOperation<T>) => Promise<Result<T>>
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
      ReturnType<Parameters<WithAuthStoreWriteLock>[0]>
    >()
  })
})
