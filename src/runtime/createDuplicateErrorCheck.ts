/**
 * 同じ Error の重複通知を判定する関数を生成する．
 *
 * @remarks
 * transport と server の両方へ通知された同一の Error を，一度だけ記録するために使う．
 * Error 以外の値は同一性を追跡せず，常に初回として扱う．
 * WeakSet で保持するため，判定のために Error の解放を妨げない．
 *
 * @returns 記録済みの Error なら true，初回の Error と Error 以外の値なら false を返す関数．
 */
export const createDuplicateErrorCheck = (): ((cause: unknown) => boolean) => {
  const handledErrors = new WeakSet<Error>()

  return (cause) => {
    if (!(cause instanceof Error)) {
      return false
    }
    if (handledErrors.has(cause)) {
      return true
    }
    handledErrors.add(cause)
    return false
  }
}
