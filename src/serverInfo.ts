/**
 * Server identity shared by MCP initialization responses and logs.
 *
 * @remarks
 * These constants are defined here independently of runtime reads of package.json.
 */
export const SERVER_INFO = {
  /** Server name exposed to MCP clients and logs. */
  NAME: '@bird-at-nemo/youtube-mcp-server',
  /** Server version exposed to MCP clients and logs. */
  VERSION: '1.0.0',
} as const
