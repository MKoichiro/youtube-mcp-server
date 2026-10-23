import './mockYoutubeFetch.ts'

const mockFetch = globalThis.fetch
const waitingRequests = new Set<() => void>()

// 並行要求の E2E 専用．2 件とも fetch に到達するまで，どちらの応答も返さない．
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  request.signal.throwIfAborted()

  await new Promise<void>((resolve) => {
    // 2 件の到達または中止で待機を解除し，中止の判定は await の直後に行う．
    const release = () => {
      request.signal.removeEventListener('abort', release)
      waitingRequests.delete(release)
      resolve()
    }

    request.signal.addEventListener('abort', release, { once: true })
    waitingRequests.add(release)
    if (waitingRequests.size === 2) {
      for (const releaseRequest of waitingRequests) {
        releaseRequest()
      }
    }
  })

  // 待機中・解放直後のどちらで中止された場合も，成功応答へ進めない．
  request.signal.throwIfAborted()
  return mockFetch(request)
}
