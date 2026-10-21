import fs from 'node:fs'
import { logger, shutdownLogging, abortLogging } from '../../../src/logging/index.ts'

const code = process.argv[2]
let failures = Number(process.argv[3])
if (code !== 'EAGAIN' && code !== 'EBUSY' && code !== 'EPIPE') {
  throw new Error('Expected a supported write failure code.')
}
if (!Number.isSafeInteger(failures) || failures < 0) {
  throw new Error('Expected a non-negative integer failure count.')
}

// Proxy で fs.write の複数の呼出形式と関数の属性を保持し，実行時だけ書込みを差し替える．
fs.write = new Proxy(fs.write, {
  apply(target, thisArg: unknown, args: unknown[]): void {
    if (args[0] === 2 && failures-- > 0) {
      // どの呼出形式でも最後の引数が callback になる．
      const callback = args.at(-1)
      if (typeof callback !== 'function') {
        throw new Error('Expected an fs.write callback.')
      }
      queueMicrotask(() => {
        Reflect.apply(callback, undefined, [Object.assign(new Error('Write failure'), { code })])
      })
      return
    }
    Reflect.apply(target, thisArg, args)
  },
})
logger.info('pending')
await shutdownLogging()
logger.info('late')
abortLogging()
