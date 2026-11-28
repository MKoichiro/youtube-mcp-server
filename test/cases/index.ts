import { e2eCases } from './e2e.ts'
import { integrationCases } from './integration.ts'
import { unitCases } from './unit.ts'

/** Definitions for all categories, available to catalog generation and consistency checks without running tests. */
export const testCases = {
  unit: unitCases,
  integration: integrationCases,
  e2e: e2eCases,
} as const
