import { glob, mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, posix } from 'node:path'

import { cruise, format } from 'dependency-cruiser'
import extractDepcruiseOptions from 'dependency-cruiser/config-utl/extract-depcruise-options'
import extractTsConfig from 'dependency-cruiser/config-utl/extract-ts-config'

const outputDirectory = '.cache/dep-graph'
const partsDirectory = join(outputDirectory, 'by-directory')
const options = await extractDepcruiseOptions('./.dependency-cruiser.mjs')
const tsConfigFile = options.tsConfig?.fileName
const { output: graph } = await cruise(
  ['src'],
  { ...options, includeOnly: '^src/', exclude: '^src/(errors|result|logging)/' },
  {},
  tsConfigFile ? { tsConfig: extractTsConfig(tsConfigFile) } : {},
)

await mkdir(partsDirectory, { recursive: true })
const all = await format(graph, { outputType: 'mermaid' })
await writeFile(join(outputDirectory, 'all.mmd'), all.output)

// dependency-cruiser uses forward slashes for module paths on every platform.
const directories = new Set(graph.modules.map(({ source }) => posix.dirname(source)))
const generatedParts = new Set()
for (const directory of directories) {
  // Highlight direct children and include one level of incoming and outgoing dependencies.
  const focus = { path: `^${RegExp.escape(directory)}/[^/]+$`, depth: 1 }
  const part = await format(graph, { outputType: 'mermaid', focus })
  const file = join(partsDirectory, `${directory}.mmd`)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, part.output)
  generatedParts.add(file)
}

// Remove obsolete subgraphs left by branch changes or directory renames.
for await (const name of glob('**/*.mmd', { cwd: partsDirectory })) {
  const file = join(partsDirectory, name)
  if (!generatedParts.has(file)) {
    await rm(file, { force: true })
  }
}

console.log(`Generated all.mmd and ${generatedParts.size} directory graphs in ${outputDirectory}`)
