import { expect } from 'vitest'

/** MCP エラー応答の共通検証に必要なフィールド． */
export type McpToolResultLike = {
  isError?: boolean | undefined
  structuredContent?: unknown
  content: readonly {
    type: string
    text?: string | undefined
  }[]
}

/**
 * 指定した文言を含む MCP エラー応答を確認する．
 *
 * @remarks
 * isError が true で，structuredContent が未定義であることを確認する．
 * content が文字列の text を持つテキストブロック 1 件であることも確認する．
 *
 * @param result - MCP Tool の応答．
 * @param messagePart - エラーテキストに含まれることを確認する文言．
 * @returns ログなどの追加検証に使う，実際のエラーテキスト全文．
 * @throws 応答の形式や文言が条件を満たさない場合にアサーションが失敗する．
 */
export const expectMcpErrorContaining = (
  result: McpToolResultLike,
  messagePart: string,
): string => {
  expect(result.isError).toBe(true)
  expect(result.structuredContent).toBeUndefined()
  expect(result.content).toHaveLength(1)

  const content = result.content[0]
  if (!content || content.type !== 'text' || typeof content.text !== 'string') {
    throw new Error('Expected a text content block.')
  }

  expect(content.text).toContain(messagePart)
  return content.text
}
