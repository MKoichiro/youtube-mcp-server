/**
 * MCP の初期化応答とログで共通に使用するサーバー情報．
 *
 * @remarks
 * `package.json` から実行時に読み込む値ではなく，ここで定義した定数を使用する．
 */
export const SERVER_INFO = {
  /** MCP クライアントとログに示すサーバーの識別名． */
  NAME: '@bird-at-nemo/youtube-mcp-server',
  /** MCP クライアントとログに示すサーバーのバージョン． */
  VERSION: '0.1.0',
} as const
