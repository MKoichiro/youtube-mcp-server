import { parseArgs } from 'node:util'

/** Server startup or terminal authentication action selected by the entry point. */
export type CliCommand =
  | { readonly kind: 'server'; readonly transport: 'stdio' | 'http' }
  | { readonly kind: 'login'; readonly clientFilePath?: string }
  | { readonly kind: 'use' }
  | { readonly kind: 'logout' }

/**
 * Selects an action from the command-line arguments.
 *
 * @param argv - Arguments following the executable name. File paths are forwarded verbatim.
 * @returns The selected action, or null for invalid arguments. Input and parser errors stay private.
 */
export const parseCliArgs = (argv: readonly string[]): CliCommand | null => {
  try {
    if (argv[0] !== 'auth') {
      const { values } = parseArgs({
        args: [...argv],
        options: { transport: { type: 'string', default: 'stdio' } },
        strict: true,
        allowPositionals: false,
      })
      const { transport } = values
      return transport === 'stdio' || transport === 'http' ? { kind: 'server', transport } : null
    }

    const [, action, ...args] = argv
    if (action !== 'login' && action !== 'use' && action !== 'logout') {
      return null
    }
    const { values } = parseArgs({
      args,
      options: { 'client-file': { type: 'string', multiple: true } },
      strict: true,
      allowPositionals: false,
    })
    const paths = values['client-file']
    if (paths === undefined) {
      return { kind: action }
    }

    const [clientFilePath] = paths
    if (action !== 'login' || paths.length !== 1 || !clientFilePath) {
      return null
    }
    return { kind: 'login', clientFilePath }
  } catch {
    return null
  }
}
