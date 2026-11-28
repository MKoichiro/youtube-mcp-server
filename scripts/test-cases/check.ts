/** Fields from Vitest's registered tests used for comparison. */
export interface CaseRegistration {
  readonly name: string
  /** Repository-relative path with forward slashes. */
  readonly testFile: string
}

type CaseDefinition = {
  readonly id: string
  readonly testFile: string
}

/**
 * Compare the IDs and paths of case definitions with registered tests and describe any discrepancies.
 *
 * @remarks
 * The comparison runs in memory, independently of Vitest and the filesystem.
 * Both inputs must use normalized repository-relative testFile paths.
 * Report tests without an ID. Descriptions and assertion values are outside this comparison.
 *
 * @param definitions - Case definitions expanded into individual patterns by listCases.
 * @param registrations - Names and file paths of the tests registered by Vitest.
 * @returns One message per discrepancy, or an empty array when all entries match.
 */
export const checkCaseRegistrations = (
  definitions: readonly CaseDefinition[],
  registrations: readonly CaseRegistration[],
): string[] => {
  const problems: string[] = []
  const expectedFiles = new Map<string, string>()
  const registeredFiles = new Map<string, string>()

  // Detect duplicates before a Map entry can overwrite an earlier value.
  // Detect duplicate definitions even when this script runs independently.
  for (const { id, testFile } of definitions) {
    if (expectedFiles.has(id)) {
      problems.push(`Duplicate definition ID: ${id}`)
    } else {
      expectedFiles.set(id, testFile)
    }
  }

  for (const { name, testFile } of registrations) {
    // Extract the ID embedded in the test name.
    const id = /^\[([^\]\s]+)\] /u.exec(name)?.[1]
    if (id === undefined) {
      problems.push(`Missing case ID: ${testFile}: ${name}`)
      continue
    }

    const previousFile = registeredFiles.get(id)
    if (previousFile !== undefined) {
      problems.push(`Duplicate registered ID: ${id} (${previousFile}, ${testFile})`)
    } else {
      registeredFiles.set(id, testFile)
    }

    const expectedFile = expectedFiles.get(id)
    if (expectedFile === undefined) {
      problems.push(`Unknown case ID: ${id} (${testFile})`)
    } else if (expectedFile !== testFile) {
      problems.push(`Wrong test file: ${id}: expected ${expectedFile}, received ${testFile}`)
    }
  }

  // Find definitions with no corresponding registered test.
  for (const [id, testFile] of expectedFiles) {
    if (!registeredFiles.has(id)) {
      problems.push(`Missing registered test: ${id} (${testFile})`)
    }
  }

  return problems
}
