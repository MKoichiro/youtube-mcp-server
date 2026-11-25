import { parseArgs } from 'node:util'

/** 実行ファイルの入口が選ぶサーバー起動または端末の認証操作． */
export type CliCommand =
  | { readonly kind: 'server'; readonly transport: 'stdio' | 'http' }
  | { readonly kind: 'login'; readonly clientFilePath?: string }
  | { readonly kind: 'use' }
  | { readonly kind: 'logout' }

/**
 * コマンドライン引数から実行する操作を選ぶ．
 *
 * @param argv - 実行ファイル名の後にある引数．ファイルパスは入力どおりに渡す．
 * @returns 実行する操作．引数が不正なら null とし，入力値や解析例外を外へ渡さない．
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
