import { spawn } from 'node:child_process'
import { win32 } from 'node:path'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { pipeline } from 'node:stream/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { createWindowsAuthStoreReader } from './createWindowsAuthStoreReader.ts'

/** Windows PowerShell の起動と DPAPI の処理に与える時間． */
const timeoutMs = 10_000

/**
 * Windows のデータ保護機能（DPAPI）を PowerShell から呼び出し，YouTube MCP サーバーの Google 連携情報を暗号化・復号する．
 * `Protect` は連携情報の JSON を UTF-8 のバイト列で受け取り，`state.dpapi` に保存する暗号文を返す．
 * `Unprotect` はその暗号文を受け取り，元の JSON の UTF-8 バイト列を返す．
 */
const runDataProtection = async (
  operation: 'Protect' | 'Unprotect',
  input: Buffer,
): Promise<Result<Buffer>> => {
  const systemRoot = process.env.SystemRoot
  if (
    process.platform !== 'win32' ||
    !systemRoot ||
    !win32.isAbsolute(systemRoot) ||
    win32.parse(systemRoot).root.length <= 1
  ) {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
  const powershell = win32.join(
    systemRoot,
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  )
  const command = `
# PowerShell の処理エラーも catch で受け，終了コード 1 で Node.js に失敗を知らせる．
$ErrorActionPreference = 'Stop'
try {
  # DPAPI を呼び出す .NET のクラス ProtectedData を読み込む．
  Add-Type -AssemblyName System.Security

  # Node.js が標準入力へ送った平文 JSON または暗号文を，バイト列のままメモリに読み込む．
  $source = [IO.MemoryStream]::new()
  [Console]::OpenStandardInput().CopyTo($source)

  # Google 連携記録の用途を示すこの固定文字列を，UTF-8 にして DPAPI の第 2 引数に渡す．
  # 復号には暗号化時と同じバイト列が必要なので，文字列や文字コードを変えると既存の state.dpapi を復号できない．
  $purpose = [Text.Encoding]::UTF8.GetBytes('youtube-mcp-server/auth/state/v1')
  # 暗号文を現在の Windows ユーザーにひも付け，同じユーザーの資格で復号できるようにする．
  $scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
  $bytes = [Security.Cryptography.ProtectedData]::${operation}($source.ToArray(), $purpose, $scope)
  # 暗号化なら暗号文，復号なら元の JSON のバイト列を，標準出力で Node.js に返す．
  [Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)
} catch { exit 1 }`

  try {
    const child = spawn(
      powershell,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      {
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
        timeout: timeoutMs,
      },
    )
    const completed = new Promise<boolean>((resolve) => {
      child.once('error', () => resolve(false))
      child.once('close', (code) => resolve(code === 0))
    })
    const [ok, sent, output] = await Promise.all([
      completed,
      pipeline(Readable.from([input]), child.stdin).then(
        () => true,
        () => false,
      ),
      buffer(child.stdout).catch(() => null),
    ])
    return ok && sent && output !== null ? success(output) : failure(EN.AUTH_STORE_UNAVAILABLE)
  } catch {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
}

/** 検証済みの連携状態の平文 JSON を UTF-8 で暗号化し，state.dpapi に保存するバイト列を返す． */
export const protectWindowsAuthRecord = (text: string): Promise<Result<Buffer>> =>
  runDataProtection('Protect', Buffer.from(text, 'utf8'))

/** 現在の Windows ユーザーの DPAPI で暗号文を復号し，UTF-8 の JSON 文字列を返す． */
export const unprotectWindowsAuthRecord = async (ciphertext: Buffer): Promise<Result<string>> => {
  const result = await runDataProtection('Unprotect', ciphertext)
  if (!result.ok) {
    return result
  }
  try {
    return success(new TextDecoder('utf-8', { fatal: true }).decode(result.data))
  } catch {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
}

/** Windows の既定の保管先から Google 連携記録を読み，復号した JSON 文字列を返す． */
export const readWindowsAuthStoreRecord = createWindowsAuthStoreReader(unprotectWindowsAuthRecord)
