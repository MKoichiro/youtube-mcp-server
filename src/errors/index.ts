import { createAppErrorClass } from '#lib/errors/createAppErrorClass'

import { errorConfigs, type ErrorName, type ErrorParams } from './errorConfigs.ts'

export { ERROR_NAMES } from './errorConfigs.ts'
export type { ErrorName, ErrorParams } from './errorConfigs.ts'

/**
 * 指定した分類に対応する，エラー生成時のオプション．
 *
 * @remarks
 * ErrorParams に undefined を含む分類では params を省略できる．
 * undefined だけの分類では Exclude の結果が never となり，
 * params 自体を指定できなくなる．
 */
export type AppErrorOptions<Name extends ErrorName = ErrorName> = {
  [Key in Name]: {
    readonly cause?: unknown
  } & (undefined extends ErrorParams[Key]
    ? { readonly params?: Exclude<ErrorParams[Key], undefined> }
    : { readonly params: ErrorParams[Key] })
}[Name]

/**
 * 分類名と，その分類に対応するオプションの組．
 *
 * @remarks
 * 分類ごとに引数の組を作り，そのいずれかを受け付ける型にする．
 * params が必須の分類では，第 2 引数の options も必須になる．
 * 任意の options には，省略と同じ意味の undefined も指定できる．
 *
 * 名前の型とオプションの型を別々に列挙すると，
 * 別の分類の params を組み合わせられるため，引数全体を組として扱う．
 */
export type AppErrorArgs = {
  [Name in ErrorName]: undefined extends ErrorParams[Name]
    ? [name: Name, options?: AppErrorOptions<Name> | undefined]
    : [name: Name, options: AppErrorOptions<Name>]
}[ErrorName]

// 実行時のクラスは一度だけ生成する．この変数は外へ公開しない．
const AppErrorClass = createAppErrorClass(errorConfigs)

/** このアプリのエラーインスタンスの型． */
export type AppError = InstanceType<typeof AppErrorClass>

/**
 * このアプリで共有するエラークラス．
 *
 * @remarks
 * 実行時のクラスを変更せず，公開するコンストラクターの引数を限定する．
 * 型アサーションは使わず，この型で許可した引数を
 * AppErrorClass が受け取れることも TypeScript に検査させる．
 *
 * 各処理はこの値を import するため，instanceof AppError も一貫して使える．
 */
export const AppError: new (...args: AppErrorArgs) => AppError = AppErrorClass
