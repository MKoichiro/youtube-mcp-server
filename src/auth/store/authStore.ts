import type { Result } from '#src/result/index'

/**
 * Read the Google authorization record for the current OS account.
 *
 * @returns The decrypted JSON, `null` if the accessible store has no record, or a lock or read failure.
 */
export type ReadAuthStoreRecord = () => Promise<Result<string | null>>

/**
 * Encrypt and atomically replace the validated record under the write lock.
 *
 * @param text - Plaintext JSON to save.
 * @returns Success without a value after saving, or a write failure.
 */
export type WriteAuthStoreRecord = (text: string) => Promise<Result<void>>

/**
 * Serialize record updates across processes sharing the same store.
 *
 * @typeParam T - Operation's success value, or `void` for a write with no return value.
 * @param operation - Called once with the store's reader and writer after acquiring the lock.
 * @returns The operation result after releasing the lock, or a lock acquisition failure.
 * @throws Propagates an exception from the operation after releasing the lock.
 */
export type WithAuthStoreWriteLock = <T>(
  operation: (
    readRecord: ReadAuthStoreRecord,
    writeRecord: WriteAuthStoreRecord,
  ) => Promise<Result<T>>,
) => Promise<Result<T>>

/** Reader and exclusive update operation supplied by the Windows and WSL stores. */
export type AuthStore = {
  readonly readRecord: ReadAuthStoreRecord
  readonly withWriteLock: WithAuthStoreWriteLock
}
