import { spawn } from 'node:child_process'

/**
 * 準備済みの yt-dlp を起動し，字幕取得処理が出力と終了を監視できるようにする．
 *
 * @param binaryPath - prepareBinary が返した実行ファイルの絶対パス．
 * @param args - 字幕一覧の取得や，選んだ字幕の保存に使う引数．1 要素が 1 引数に対応する．
 * @returns 標準出力・標準エラーを読み，起動失敗や終了を検知するための子プロセス．
 */
export const startYtDlpProcess = (binaryPath: string, args: readonly string[]) => {
  const commandArgs = [
    '--ignore-config',
    '--no-cache-dir',
    // YouTube の処理で JavaScript が必要なときは，MCP サーバー自身を動かしている Node.js を使う．
    '--no-js-runtimes',
    '--js-runtimes',
    `node:${process.execPath}`,
    '--no-playlist',
    '--skip-download',
    // 手順 0 の実測と同じく，通信と動画情報の取得は各 1 回まで再試行し，その前に 1 秒待つ．
    '--retries',
    '1',
    '--extractor-retries',
    '1',
    '--retry-sleep',
    'http:1',
    '--retry-sleep',
    'extractor:1',
    ...args,
  ]

  // 子プロセスで yt-dlp を起動する．
  return spawn(binaryPath, commandArgs, {
    shell: false,
    windowsHide: true,
    // WSL・Linux・macOS では，後でこの要求のプロセス群にまとめて終了を通知できるようにする．
    detached: process.platform !== 'win32',
    // 標準入力は使わず，標準出力と標準エラーは MCP サーバーが別々に読み取る．
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}
