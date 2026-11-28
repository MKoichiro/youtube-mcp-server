import type {
  CaseCatalog,
  CaseDescription,
  CaseGroup,
  CasePattern,
  CaseTree,
  ListedCase,
} from './types.ts'

/**
 * Combine the stable ID and name so a test result identifies its case definition.
 *
 * @param definition - Case whose ID and title identify the test.
 * @returns The bracketed case ID followed by its title.
 */
export const caseTitle = (definition: CaseDescription): string =>
  `[${definition.id}] ${definition.title}`

/**
 * Expand shared conditions and expected results into individual patterns.
 * Build IDs from stable definition keys independently of descriptions or array positions.
 *
 * @param group - Case group supplying the shared ID, title, preconditions and expectation.
 * @param key - Stable pattern key used to qualify the case ID.
 * @param pattern - Pattern-specific label, conditions and optional expectation.
 * @returns A description for this pattern with its qualified ID.
 */
const describePattern = (group: CaseGroup, key: string, pattern: CasePattern): CaseDescription => ({
  id: `${group.id}.${key}`,
  title: `${group.title}: ${pattern.label}`,
  condition: `${group.condition} ${pattern.condition}`,
  expectedResult: pattern.expectedResult ?? group.expectedResult,
})

/**
 * Match case definitions to test data by pattern key.
 *
 * @remarks
 * Return rows in definition order regardless of the input object's key order.
 * Detect missing and extra keys during both type checking and execution.
 * Keep the original value or reference in each row's data field.
 *
 * @param group - Shared description and named patterns.
 * @param data - Inputs and expected values keyed by pattern.
 * @returns Rows containing a display name, description and execution data for Vitest's it.each.
 * @throws If the pattern keys differ from the data keys.
 */
export const caseRows = <
  Group extends CaseGroup,
  Data extends Record<keyof Group['patterns'], unknown>,
>(
  group: Group,
  data: Data & Record<Exclude<keyof Data, keyof Group['patterns']>, never>,
): { name: string; definition: CaseDescription; data: Data[keyof Data] }[] => {
  const patternKeys = Object.keys(group.patterns)
  const dataKeys = Object.keys(data)
  const missing = patternKeys.filter((key) => !Object.hasOwn(data, key))
  const extra = dataKeys.filter((key) => !Object.hasOwn(group.patterns, key))

  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `Case data keys do not match ${group.id}: missing [${missing.join(', ')}]; extra [${extra.join(', ')}]`,
    )
  }

  return Object.entries(group.patterns).map(([key, pattern]) => {
    const definition = describePattern(group, key, pattern)
    return {
      name: caseTitle(definition),
      definition,
      // The preceding check established that each enumerated key is an own property of data.
      data: data[key as keyof Data],
    }
  })
}

/**
 * Identify case descriptions while walking the category tree.
 *
 * @param value - Entry at the current level of the test catalog.
 * @returns True for a case or pattern group with its own string ID.
 */
const isDescription = (
  value: CaseDescription | CaseGroup | CaseTree,
): value is CaseDescription | CaseGroup => 'id' in value && typeof value.id === 'string'

/**
 * Expand a category's definitions into one description per registered test.
 *
 * @remarks
 * Read definitions without loading tests or product code or starting mocks or child processes.
 * Emit one row per ordinary case or one row per pattern for parameterized cases.
 * The catalog describes cases independently of the concrete inputs and expected values used in tests.
 *
 * @param catalog - Definitions for the unit, integration or end-to-end category.
 * @returns IDs, names, conditions, expected behavior and test paths in definition order.
 */
export const listCases = (catalog: CaseCatalog): ListedCase[] => {
  const result: ListedCase[] = []
  /**
   * Append the cases from a suite to the output list.
   *
   * @param tree - Tree of ordinary cases and parameter groups to visit.
   * @param testFile - Repository-relative path of the suite implementing these cases.
   * @returns No value. Appends rows in definition order.
   */
  const visit = (tree: CaseTree, testFile: string): void => {
    for (const entry of Object.values(tree)) {
      if (!isDescription(entry)) {
        visit(entry, testFile)
      } else if ('patterns' in entry) {
        for (const [key, pattern] of Object.entries(entry.patterns)) {
          result.push({ ...describePattern(entry, key, pattern), testFile })
        }
      } else {
        result.push({ ...entry, testFile })
      }
    }
  }
  for (const suite of Object.values(catalog)) {
    visit(suite.cases, suite.testFile)
  }
  return result
}
