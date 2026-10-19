import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // 文書生成先などにコピーされたテストを実行しない．
    include: ['test/**/*.test.ts'],
    // it.each の $name へ渡す固定 ID と説明を，省略せず実行結果へ残す．
    // 途中で切られると，分類別の説明定義と結果を ID で照合できなくなる．
    taskTitleValueFormatTruncate: Number.POSITIVE_INFINITY,
  },
})
