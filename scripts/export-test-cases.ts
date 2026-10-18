import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { listCases } from '../test/cases/helpers.ts'
import { testCases } from '../test/cases/index.ts'
import { renderCaseTables } from './test-cases/render.ts'

// CLI 専用の入口．テストは副作用のない render.ts を読み込んで整形処理を検証する．
// ケース定義だけを読むため，Vitest や MCP サーバーを起動する必要はない．
try {
  // 現時点のコマンドは常に全分類・両形式を出力する．指定間違いを黙って無視しない．
  if (process.argv.length > 2) {
    throw new Error('This command accepts no arguments. Usage: npm run test:cases:export')
  }

  // cwd ではなくスクリプトの場所を基準にし，常にこのリポジトリ内へ出力する．
  const outputDirectory = new URL('../.cache/test-cases/en/', import.meta.url)
  const tables = Object.entries(testCases).map(([category, catalog]) => {
    const rows = listCases(catalog)
    return { category, count: rows.length, ...renderCaseTables(rows) }
  })

  await mkdir(outputDirectory, { recursive: true })
  for (const { category, count, markdown, csv } of tables) {
    // 同名の生成物を再作成する．出力先の他のファイルや翻訳版は削除しない．
    await writeFile(new URL(`${category}.md`, outputDirectory), markdown, 'utf8')
    await writeFile(new URL(`${category}.csv`, outputDirectory), csv, 'utf8')
    console.log(`${category}: ${count} cases -> ${category}.md, ${category}.csv`)
  }
  console.log(`Output: ${fileURLToPath(outputDirectory)}`)
} catch (error) {
  // 書き込みに失敗した場合も，シェルや npm に失敗を伝える．
  // 途中まで生成された場合は，原因を解消して同じコマンドを再実行する．
  console.error(
    'Failed to export test cases:',
    error instanceof Error ? error.message : String(error),
  )
  process.exitCode = 1
}
