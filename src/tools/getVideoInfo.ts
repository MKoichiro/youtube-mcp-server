import type { CallToolResult } from '@modelcontextprotocol/server'
import { normalizeVideoId } from '../youtube/normalizeVideoId.ts'
import { fetchVideoInfo } from '../youtube/fetchVideoInfo.ts'
import { parseVideoInfo } from '../youtube/parseVideoInfo.ts'

const mcpFailure = (message: string): CallToolResult => {
  console.error(message)

  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  }
}

/**
 * YouTube 動画情報を取得し，MCP Tool の実行結果として返す．
 *
 * @remarks
 * `normalizeVideoId`，`fetchVideoInfo`，`parseVideoInfo` を順に呼び出す．
 * 動画 URL・ID の検証，通信，API レスポンスの検証・変換は，
 * それぞれの関数へ委譲する．
 * 各処理が失敗結果を返した場合は，後続の処理を実行しない．
 *
 * 成功時は，動画情報を JSON として返却可能なオブジェクトへ整える．
 * `publishedDate` は Date から ISO 8601 形式の文字列へ変換し，
 * null の場合はそのまま保持する．
 * 説明文の省略やサムネイルの選別は行わず，解析結果をすべて含める．
 *
 * 整えたオブジェクトを `structuredContent` に設定し，
 * 同じオブジェクトを JSON 文字列化したものを，
 * `content` の text 要素として設定する．
 *
 * 想定される失敗は，その理由を説明する text 要素と
 * `isError: true` を含む実行結果へ変換する．
 * 想定外の例外もこの関数で捕捉し，内部情報を含まないエラー説明を返す．
 * 失敗のログはこの関数で stderr へ出力し，stdout へは出力しない．
 * API キーをログや実行結果に含めない．
 *
 * API キーの読み込みと設定確認，Tool の登録，入力スキーマの検証，
 * stdio 接続は，サーバーの起動処理と MCP SDK が担当する．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @param apiKey - 起動時に設定を確認した YouTube Data API の API キー．
 * MCP クライアントの入力には含めず，サーバー側から渡す．
 * @returns 成功時は動画情報，失敗時はエラー説明を含む
 * MCP Tool の実行結果で解決する Promise．
 */
export const getVideoInfo = async (video: string, apiKey: string): Promise<CallToolResult> => {
  try {
    // 動画 ID の正規化
    const normalizeResult = normalizeVideoId(video)
    if (!normalizeResult.ok) {
      return mcpFailure(normalizeResult.message)
    }

    // 動画情報の取得
    const rawVideoInfo = await fetchVideoInfo(normalizeResult.videoId, apiKey)
    if (!rawVideoInfo.ok) {
      return mcpFailure(rawVideoInfo.message)
    }

    // 動画情報の正規化
    const parseResult = parseVideoInfo(rawVideoInfo.data)
    if (!parseResult.ok) {
      return mcpFailure(parseResult.message)
    }
    const videoInfo = parseResult.videoInfo

    const output = {
      ...videoInfo,
      publishedDate: videoInfo.publishedDate?.toISOString() ?? null,
    }

    return {
      isError: false,
      structuredContent: output,
      content: [{ type: 'text', text: JSON.stringify(output) }],
    }
  } catch {
    return mcpFailure(
      `Unexpected error: Failed to retrieve video information. (function: ${getVideoInfo.name} code: XXX)`,
    )
  }
}
