// Use JavaScript so the configuration can include explanatory comments.
// The .mjs extension tells Node.js to load this file as an ES module.
export default {
  // Omit statement-ending semicolons.
  semi: false,
  // Prefer single quotes in JavaScript and TypeScript.
  // JSON requires double quotes.
  singleQuote: true,
  // Include trailing commas in multiline arrays, objects and argument lists where permitted.
  trailingComma: 'all',
  // Indent each level by two spaces.
  tabWidth: 2,
  // Use spaces for indentation.
  useTabs: false,
  // Use 100 columns as a wrapping target. Individual lines can extend beyond it.
  printWidth: 100,
  // Use LF line endings throughout the project.
  endOfLine: 'lf',
  // Format VS Code and TypeScript configuration files as JSONC.
  overrides: [
    {
      files: ['.vscode/*.json', 'tsconfig*.json'],
      options: {
        parser: 'jsonc',
      },
    },
  ],
}
