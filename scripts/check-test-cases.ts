/*
 * ケース定義と Vitest に登録されたテストの ID・配置を照合する．
 *
 * 実行: npm run test:cases:check
 * 引数: なし
 * 終了コード: 一致すれば 0，収集失敗や不整合があれば 1．
 *
 * import・setupFiles・テスト登録処理は評価するが，検証用の関数や beforeAll などの関数は実行しない．
 * skip・todo も登録済みのテストとして照合する．
 */

import { relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createVitest } from 'vitest/node'
import { listCases } from '../test/cases/helpers.ts'
import { testCases } from '../test/cases/index.ts'
import { checkCaseRegistrations, type CaseRegistration } from './test-cases/check.ts'

const main = async (): Promise<void> => {
  // このスクリプトは引数を受け付けない．指定された引数を黙って無視せず，誤用として知らせる．
  if (process.argv.length > 2) {
    throw new Error('This command accepts no arguments. Usage: npm run test:cases:check')
  }

  const root = fileURLToPath(new URL('../', import.meta.url))

  // 起動したディレクトリや OS によって，パスの比較結果が変わらないようにする．
  const relativePath = (file: string): string =>
    relative(root, resolve(root, file)).split(sep).join('/')

  // 1. ケース定義ファイルから収集
  // 単体・結合・E2E の全分類を，each の各パターンまで展開する．
  const definitions = Object.values(testCases).flatMap((catalog) =>
    listCases(catalog).map(({ id, testFile }) => ({
      id,
      testFile: relativePath(testFile),
    })),
  )

  // 2. テストコードから登録されるテストを収集
  // テストの収集（・実行）を操作するための Vitest インスタンスを生成．
  // 既存の include・exclude などを読み，通常実行と同じ対象を収集する．
  const vitest = await createVitest({
    root,
    config: resolve(root, 'vitest.config.mjs'),
    // ファイル変更を監視して再実行するモードを無効にする．
    watch: false,
    // it.only や describe.only があれば失敗にする．
    allowOnly: false,
  })

  try {
    // テスト一覧を取得：
    // 静的解析では caseRows の戻り値を展開できないため，`staticParse: false` とし登録処理を実行する．
    // import・describe・setupFiles は評価するが，it や beforeAll などに渡した関数は実行しない．
    const { testModules, unhandledErrors } = await vitest.collect(undefined, {
      staticParse: false,
    })

    const collectionErrors: unknown[] = [...unhandledErrors]
    const registrations: CaseRegistration[] = []

    for (const testModule of testModules) {
      // モジュール単位：ファイル単位の読み込みエラーを収集する．
      collectionErrors.push(...testModule.errors())

      // テストスイート単位：describe 内の登録処理が失敗した場合も拾う．
      for (const suite of testModule.children.allSuites()) {
        collectionErrors.push(...suite.errors())
      }

      // テストケース単位：
      // 入れ子や each の各行も含む．skip・todo も「登録済み」として照合する．
      for (const testCase of testModule.children.allTests()) {
        const result = testCase.result()

        // 個別テストに付く収集時エラーも拾う．c.f.) allowOnly: false
        if (result.state === 'failed') {
          collectionErrors.push(...result.errors)
        }

        // 登録されたテストの名前と配置を記録する．
        registrations.push({
          // it に付けた name を取得する（id を逆引きするため）．
          name: testCase.name,
          testFile: relativePath(testModule.moduleId),
        })
      }
    }

    // 収集中のエラー
    if (collectionErrors.length > 0) {
      throw new AggregateError(collectionErrors, 'Failed to collect test cases')
    }
    // テスト登録 0 件
    if (registrations.length === 0) {
      throw new Error('No tests were collected')
    }

    // 3. ケース定義ファイルとテストコード（登録済みテスト）の照合
    // ケース定義側・テストコード側それぞれ id の重複チェックも行う．
    const problems = checkCaseRegistrations(definitions, registrations)
    if (problems.length > 0) {
      throw new Error(`Test case registration check failed:\n${problems.join('\n')}`)
    }

    console.log(`Test case registrations match: ${registrations.length} cases`)
  } finally {
    // 成功・失敗のどちらでも，ワーカーなどの資源を解放する．
    await vitest.close()
  }
}

try {
  await main()
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
