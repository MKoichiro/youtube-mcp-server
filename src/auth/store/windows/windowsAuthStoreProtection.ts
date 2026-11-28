import { spawn } from 'node:child_process'
import { win32 } from 'node:path'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { pipeline } from 'node:stream/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { createWindowsAuthStoreReader } from './createWindowsAuthStoreReader.ts'

/** Timeout for starting PowerShell and completing the DPAPI operation. */
const timeoutMs = 10_000

/**
 * Run Windows Data Protection (DPAPI) through PowerShell for the current user.
 *
 * @param operation - Encrypt plaintext with `Protect` or decrypt ciphertext with `Unprotect`.
 * @param input - UTF-8 JSON for encryption, or the contents of `state.dpapi` for decryption.
 * @returns The encrypted or decrypted bytes, or a store failure.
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
# Treat PowerShell errors as terminating so Node.js receives exit code 1.
$ErrorActionPreference = 'Stop'
try {
  # Load the .NET ProtectedData class that calls DPAPI.
  Add-Type -AssemblyName System.Security

  # Read the plaintext JSON or ciphertext from Node.js as bytes.
  $source = [IO.MemoryStream]::new()
  [Console]::OpenStandardInput().CopyTo($source)

  # Use the fixed purpose string as additional entropy for this authorization record.
  # Existing files require the same bytes during decryption, including the UTF-8 encoding.
  $purpose = [Text.Encoding]::UTF8.GetBytes('youtube-mcp-server/auth/state/v1')
  # Bind the ciphertext to the current Windows account.
  $scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
  $bytes = [Security.Cryptography.ProtectedData]::${operation}($source.ToArray(), $purpose, $scope)
  # Return ciphertext on encryption or the original JSON bytes on decryption.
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

/**
 * Encrypt a validated authorization record with the current user's DPAPI credentials.
 *
 * @param text - Plaintext authorization JSON encoded as UTF-8 before encryption.
 * @returns Ciphertext to write to `state.dpapi`, or a store failure.
 */
export const protectWindowsAuthRecord = (text: string): Promise<Result<Buffer>> =>
  runDataProtection('Protect', Buffer.from(text, 'utf8'))

/**
 * Decrypt the Windows store file as UTF-8 JSON.
 *
 * @param ciphertext - Bytes read from `state.dpapi`.
 * @returns The decrypted JSON text, or a store failure for decryption or decoding errors.
 */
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

/**
 * Read the default Windows authorization record.
 *
 * @returns Decrypted JSON, `null` if the record is absent, or a store failure.
 */
export const readWindowsAuthStoreRecord = createWindowsAuthStoreReader(unprotectWindowsAuthRecord)
