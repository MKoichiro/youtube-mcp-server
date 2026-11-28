/** Describe the name, conditions and expected behavior of one executable test. */
export interface CaseDescription {
  /** Stable identifier for the category, subject and behavior, independent of display order or wording. */
  readonly id: string
  /** English name shared by the Vitest display and the catalog. */
  readonly title: string
  /** Inputs and preconditions in prose. Concrete values live in the test file. */
  readonly condition: string
  /** Description of success, independent of the expected value compared in an assertion. */
  readonly expectedResult: string
}

/** Description of one pattern within a shared test case. */
export interface CasePattern {
  /** Short English display name for the pattern. */
  readonly label: string
  /** Pattern-specific conditions added to the shared test preconditions. */
  readonly condition: string
  /** Override the shared expectation only when a pattern expects different behavior. */
  readonly expectedResult?: string
}

/** Definition for running the same assertions with several sets of input data. */
export interface CaseGroup extends CaseDescription {
  /** Stable keys associate each pattern with its data independently of array positions. */
  readonly patterns: Readonly<Record<string, CasePattern>>
}

/** Hierarchy of test cases, including definitions for nested describe.each subjects. */
export interface CaseTree {
  readonly [key: string]: CaseDescription | CaseGroup | CaseTree
}

/** Definitions associated with a single test file. */
export interface CaseSuite {
  /** Repository-relative path for locating the test implementation from the catalog. */
  readonly testFile: string
  readonly cases: CaseTree
}

/** Definition format published by unit, integration and end-to-end categories. */
export type CaseCatalog = Readonly<Record<string, CaseSuite>>

/** Expanded catalog row independent of execution data and Vitest. */
export interface ListedCase extends CaseDescription {
  readonly testFile: string
}
