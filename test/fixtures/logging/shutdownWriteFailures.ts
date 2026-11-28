import fs from 'node:fs'

import { abortLogging, logger, shutdownLogging } from '#src/logging/index'

const code = process.argv[2]
let failures = Number(process.argv[3])
if (code !== 'EAGAIN' && code !== 'EBUSY' && code !== 'EPIPE') {
  throw new Error('Expected a supported write failure code.')
}
if (!Number.isSafeInteger(failures) || failures < 0) {
  throw new Error('Expected a non-negative integer failure count.')
}

// Preserve fs.write overloads and properties while intercepting calls at runtime.
fs.write = new Proxy(fs.write, {
  /**
   * Inject the requested number of asynchronous stderr write failures.
   *
   * @param target - Original write implementation.
   * @param thisArg - Receiver to use when delegating to the original.
   * @param args - Arguments of the active write overload.
   * @returns No value.
   * @throws If an intercepted write has no callback.
   */
  apply(target, thisArg: unknown, args: unknown[]): void {
    if (args[0] === 2 && failures-- > 0) {
      // The final argument is the callback for every overload.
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
