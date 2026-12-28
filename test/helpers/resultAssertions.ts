import { assert, expect } from 'vitest'

import { AppError, type ErrorName } from '#src/errors/index'
import type { Result } from '#src/result/index'

/**
 * Check that a failure has a nonempty message and a safe integer error code.
 *
 * @param result - Result whose failure shape is being tested.
 * @returns The original error reference for further assertions.
 * @throws If the result succeeded or its message or code fails validation.
 */
export const expectFailureResult = (result: Result<unknown, unknown>): AppError => {
  assert(!result.ok, 'Expected a failure result')
  expect(result.error.message).toMatch(/\S/)
  expect(Number.isSafeInteger(result.error.code)).toBe(true)
  return result.error
}

/**
 * Check the public name, code and diagnostic fields of an authorization failure, including the absence of a cause.
 *
 * @param result - Authorization result under test.
 * @param name - Expected public error classification.
 * @param code - Expected numeric error code.
 * @param params - Expected diagnostic parameters. Defaults to an empty object.
 * @returns The checked error for further assertions.
 * @throws If the result or any error field fails an assertion.
 */
export const expectAuthFailure = (
  result: Result<unknown>,
  name: ErrorName,
  code: number,
  params: Readonly<Record<string, unknown>> = {},
): AppError => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(name)
  expect(error.code).toBe(code)
  expect(error.params).toStrictEqual(params)
  expect(error).not.toHaveProperty('cause')
  return error
}
