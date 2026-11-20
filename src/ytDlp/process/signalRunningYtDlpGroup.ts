import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'

/**
 * WSL・Linux・macOS で，実行中の yt-dlp と同じグループに終了シグナルを送る．
 *
 * @param child - startYtDlpProcess が独立したグループで起動した，この字幕要求の子プロセス．
 * @param signal - 終了を要求する SIGTERM，または強制終了を指示する SIGKILL．
 * @returns sent は送信済み，absent は起動失敗などで対象なし，
 * leader-exited は yt-dlp 自身の終了を検知済みでグループへの送信を見送ったことを表す．
 * @throws Windows からの呼び出し，不正な PID，権限不足などの送信エラー．
 */
export const signalRunningYtDlpGroup = (
  child: ReturnType<typeof startYtDlpProcess>,
  signal: 'SIGTERM' | 'SIGKILL',
): 'sent' | 'absent' | 'leader-exited' => {
  if (process.platform === 'win32') {
    throw new Error('POSIX process group signals are unavailable on Windows')
  }

  const pid = child.pid
  if (pid === undefined) {
    return 'absent'
  }
  // 0 と -1 は OS 上で特別な送信先を表す．通常の子の PID だけを使う．
  if (!Number.isSafeInteger(pid) || pid <= 1) {
    throw new RangeError(`Invalid yt-dlp process ID: ${pid}`)
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    // 終了済みハンドルに残る古い PID を使って，別のグループへ送ってしまうことを避ける．
    return 'leader-exited'
  }

  try {
    // detached で起動した子の PID は，そのグループの ID と同じ．負にするとグループ宛てになる．
    process.kill(-pid, signal)
    return 'sent'
  } catch (error) {
    // 確認と送信の間に対象が消えることもある．それ以外のエラーは元のまま伝える．
    if (error instanceof Error && 'code' in error && error.code === 'ESRCH') {
      return 'absent'
    }
    throw error
  }
}
