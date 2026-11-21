import { createReadStream } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buffer } from 'node:stream/consumers'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { checkSubtitleCommandExit } from '#src/ytDlp/subtitles/checkSubtitleCommandExit'
import type {
  SubtitleCandidate,
  SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'

// 生の WebVTT をメモリに読み込む際の暫定上限．
const MAX_VTT_BYTES = 64 * 1024 * 1024
const LOG_LIMIT_BYTES = 1024 * 1024

const readWebVtt = async (path: string, signal: AbortSignal): Promise<Result<string>> => {
  // end の位置も読むので，上限を 1 バイト超えた時点で検出できる．
  // 終了・エラー時のクローズは ReadStream に任せ，元の読み取りエラーを伝える．
  const input = createReadStream(path, { start: 0, end: MAX_VTT_BYTES, signal })
  const bytes = await buffer(input)
  if (bytes.length > MAX_VTT_BYTES) {
    return failure(EN.TRANSCRIPT_WEBVTT_TOO_LARGE, { params: { limitBytes: MAX_VTT_BYTES } })
  }
  const text = bytes.toString('utf8')
  if (!/^\uFEFF?WEBVTT(?:[ \t\r\n]|$)/u.test(text)) {
    return failure(EN.TRANSCRIPT_WEBVTT_INVALID)
  }
  return success(text)
}

/**
 * 選んだ字幕の WebVTT を取得する．同じ候補に複数の VTT 形式があれば元順の末尾を使う．
 *
 * @param binaryPath - prepareBinary が返した実行ファイルの絶対パス．
 * @param info - この動画の字幕一覧．動画 ID と共通 HTTP ヘッダーを使う．
 * @param candidate - この一覧から selectSubtitleCandidate が選んだ候補．
 * @param signal - 字幕要求全体の中止・期限のシグナル．
 * @returns result は WebVTT 全文を持つ成功，またはコマンドの異常終了，本文の上限超過，署名不正に対応する失敗を返す．
 * cleanup は子プロセスの終了と一時ディレクトリの削除結果を返す．
 * @throws 開始前に中止されていればその理由．開始後の中止や，ファイル操作などで生じた例外は result の拒否で伝える．
 */
export const fetchSelectedWebVtt = (
  binaryPath: string,
  info: SubtitleInfo,
  candidate: SubtitleCandidate,
  signal: AbortSignal,
) => {
  signal.throwIfAborted()
  let directory: string | undefined
  let processCleanup: ReturnType<typeof runYtDlp>['cleanup'] | undefined

  const download = async () => {
    const format = candidate.vttFormats.at(-1)
    if (format?.ext !== 'vtt' || !format.url) {
      throw new Error('No WebVTT format is available for the selected subtitle')
    }

    const manual = candidate.subtitleType === 'manual'
    // selected は保存用の固定タグ．元のタグや署名付き URL をファイル名に含めない．
    const downloadInfo = {
      id: info.id,
      title: info.id,
      extractor: 'youtube',
      extractor_key: 'Youtube',
      http_headers: info.http_headers,
      [manual ? 'subtitles' : 'automatic_captions']: { selected: [format] },
    }
    directory = await mkdtemp(join(tmpdir(), 'youtube-mcp-subtitle-'))
    const infoPath = join(directory, 'source.json')
    await writeFile(infoPath, JSON.stringify(downloadInfo), { flag: 'wx', mode: 0o600, signal })

    const running = runYtDlp(
      binaryPath,
      [
        '--load-info-json',
        infoPath,
        // 入力 JSON には動画形式を含めず，選んだ字幕だけを保存する．
        '--ignore-no-formats-error',
        manual ? '--write-subs' : '--write-auto-subs',
        '--sub-langs',
        'selected',
        '--sub-format',
        'vtt',
        '--paths',
        directory,
        '--output',
        'subtitle.%(ext)s',
        '--no-progress',
        '--abort-on-unavailable-fragments',
        '--fragment-retries',
        '1',
        '--retry-sleep',
        'fragment:1',
      ],
      { stdoutBytes: LOG_LIMIT_BYTES, stderrBytes: LOG_LIMIT_BYTES },
      signal,
    )
    processCleanup = running.cleanup
    const output = await running.result
    signal.throwIfAborted()
    const exit = checkSubtitleCommandExit('download', output)
    if (!exit.ok) {
      return exit
    }
    return readWebVtt(join(directory, 'subtitle.selected.vtt'), signal)
  }

  const cleanUp = async () => {
    try {
      const state = await processCleanup
      if (state?.status === 'unconfirmed') {
        // 終了未確認の子が書き込んでいる可能性があるため，作業場所を残す．
        return { ...state, directory }
      }
      if (directory !== undefined) {
        await rm(directory, { recursive: true, force: true })
      }
      return { status: 'closed' as const }
    } catch (cause) {
      return { status: 'unconfirmed' as const, cause, directory }
    }
  }

  const result = download().finally(() => signal.throwIfAborted())
  return { result, cleanup: result.then(cleanUp, cleanUp) }
}
