// dependency-cruiser の設定．npm run deps:graph から，src のモジュール間の依存を解析する．
/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  options: {
    // 依存パッケージの内部までは解析しない．
    doNotFollow: { path: 'node_modules' },
    // JavaScript への変換後に残る依存だけを解析し，import type など型だけの参照は含めない．
    tsPreCompilationDeps: false,
    // TypeScript から JavaScript への変換に，tsconfig.json の compilerOptions を使う．
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      // package.json の imports・exports の条件名．development で #src/* などを .ts のソースへ解決する．
      conditionNames: ['development', 'import', 'require', 'node', 'default'],
      // 依存パッケージの公開範囲を，package.json の exports から読み取る．
      exportsFields: ['exports'],
      // 拡張子を省略した import を解決するときに試す拡張子．
      extensions: ['.ts', '.js', '.json'],
    },
  },
}
