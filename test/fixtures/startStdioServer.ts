import { youtube } from '@googleapis/youtube'

import { runApplication } from '#src/runtime/runApplication'

// development 条件を付けずに起動し，#src はビルド済みの dist/src を参照する．
const rootUrl = process.argv[2]
if (rootUrl === undefined) {
  throw new Error('Expected the local HTTP fixture URL as the first argument.')
}
const endpoint = new URL(rootUrl)
if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1') {
  throw new Error('Expected an HTTP fixture on the loopback interface.')
}

// API キーの検証・trim・サーバー生成・終了処理は，本番と同じ起動関数が担当する．
runApplication('stdio', (apiKey) => youtube({ version: 'v3', auth: apiKey, rootUrl }))
