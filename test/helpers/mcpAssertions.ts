import { expect } from 'vitest'

/** Subset of the MCP tool result inspected by error assertions. */
export type McpToolResultLike = {
  isError?: boolean | undefined
  structuredContent?: unknown
  content: readonly {
    type: string
    text?: string | undefined
  }[]
}

/**
 * Check the MCP error flag, absence of structured content and single text block containing the expected text.
 *
 * @param result - MCP tool response under test.
 * @param messagePart - Substring required in the error text.
 * @returns The full error text for further assertions.
 * @throws If the response shape or text fails an assertion.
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
