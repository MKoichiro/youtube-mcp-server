import { e2eCases } from './e2e.ts'
import { integrationCases } from './integration.ts'
import { unitCases } from './unit.ts'

/** 全分類の説明定義．テストを実行せず，一覧作成や整合性確認から参照できる． */
export const testCases = {
  unit: unitCases,
  integration: integrationCases,
  e2e: e2eCases,
} as const
