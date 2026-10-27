import { createServer, type RequestListener } from 'node:http'

/** 試験用 HTTP サーバーへ到達した要求． */
export type YoutubeHttpRequest = {
  /** Node.js が受け取った HTTP メソッド． */
  method: string | undefined
  /** 待受先を基準に解析した要求 URL． */
  url: URL
}

/** 実 SDK の通信先として使う，ローカル HTTP サーバーの操作口． */
export type YoutubeHttpServer = {
  /** SDK の rootUrl へ渡す，末尾が / のループバック URL． */
  rootUrl: string
  /** 到達順に追加される要求の記録． */
  requests: readonly YoutubeHttpRequest[]
  /** 新規受付と既存接続を閉じ，終了を待つ．繰り返し呼んでも同じ Promise を返す． */
  close: () => Promise<void>
}

/**
 * 要求を記録し，指定された handler へ応答の制御を渡す HTTP サーバーを起動する．
 *
 * @remarks
 * 127.0.0.1 の空きポートを使う．handler は同期的に呼ばれ，本文や応答時点はテストが決める．
 * テストの後始末では close を呼び，応答待ちの接続も含めて終了を待つ．
 *
 * @param handler - 要求を記録した直後に呼ぶ Node.js の要求リスナー．
 * @returns 待受先，要求の記録，冪等な終了関数．
 * @throws 待受を開始できない場合．
 */
export const createYoutubeHttpServer = async (
  handler: RequestListener,
): Promise<YoutubeHttpServer> => {
  const requests: YoutubeHttpRequest[] = []
  const server = createServer((request, response) => {
    requests.push({
      method: request.method,
      url: new URL(request.url ?? '/', rootUrl),
    })
    handler(request, response)
  })
  let closing: Promise<void> | undefined

  const close = (): Promise<void> => {
    closing ??= new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error)
        } else {
          resolve()
        }
      })
      // 受付停止後に，本文を返さず保留している接続も解放する．
      server.closeAllConnections()
    })
    return closing
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject)
      resolve()
    })
  })

  const address = server.address()
  if (address === null || typeof address === 'string') {
    await close()
    throw new Error('Expected an IP address for the YouTube HTTP fixture.')
  }
  const rootUrl = `http://127.0.0.1:${address.port}/`

  return { rootUrl, requests, close }
}
