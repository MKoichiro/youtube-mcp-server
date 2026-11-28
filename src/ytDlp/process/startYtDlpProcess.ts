import { spawn } from 'node:child_process'

/**
 * Starts the prepared yt-dlp executable so subtitle fetching can observe its output and exit.
 *
 * @param binaryPath - Absolute executable path returned by prepareBinary.
 * @param args - Arguments for listing tracks or saving subtitles, with one entry per argument.
 * @returns Child handle for reading stdout and stderr and observing startup failure or closure.
 * @throws Propagates synchronous errors from spawn, such as an invalid executable path or argument.
 */
export const startYtDlpProcess = (binaryPath: string, args: readonly string[]) => {
  const commandArgs = [
    '--ignore-config',
    '--no-cache-dir',
    // Use the MCP server's Node.js executable when YouTube extraction needs JavaScript.
    '--no-js-runtimes',
    '--js-runtimes',
    `node:${process.execPath}`,
    '--no-playlist',
    '--skip-download',
    // Allow one retry after a one-second delay for network and extraction failures, matching the initial measurements.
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

  // Start yt-dlp in a child process.
  return spawn(binaryPath, commandArgs, {
    shell: false,
    windowsHide: true,
    // Create a process group on WSL, Linux, and macOS so this request can terminate its descendants.
    detached: process.platform !== 'win32',
    // Ignore stdin and let the MCP server drain stdout and stderr separately.
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}
