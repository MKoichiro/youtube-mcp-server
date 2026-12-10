import { youtube } from '@googleapis/youtube'

import { runApplication } from '#src/runtime/runApplication'

import { createGeminiAnalyzerFactory } from './geminiAnalyzerFactory.ts'

// Without the development condition, #src resolves to the compiled code in dist/src.
const rootUrl = process.argv[2]
if (rootUrl === undefined) {
  throw new Error('Expected the local HTTP fixture URL as the first argument.')
}
const endpoint = new URL(rootUrl)
if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1') {
  throw new Error('Expected an HTTP fixture on the loopback interface.')
}

// Use production startup for API key validation and trimming, server creation and shutdown.
// The optional second argument is the Gemini fixture for a test that configures a Gemini API key.
runApplication(
  'stdio',
  (apiKey) => youtube({ version: 'v3', auth: apiKey, rootUrl }),
  createGeminiAnalyzerFactory(process.argv[3]),
)
