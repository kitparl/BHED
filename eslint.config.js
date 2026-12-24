import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import ts from 'typescript-eslint'

/** Keeps layers pointing one way: engine <- content <- ui <- web, and engine <- solver <- server. */
const forbid = (files, group, message) => ({
  files,
  rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns: [{ group, message }] }] },
})

export default ts.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'test-results/**',
      'node_modules/**',
      'reference/**',
      'scripts/**',
      'tests/*.mjs',
      '.local/**',
      'design/**',
    ],
  },
  js.configs.recommended,
  { plugins: { '@typescript-eslint': ts.plugin } },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [ts.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-unnecessary-type-parameters': 'off',
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true, ignoreVoidOperator: true }],
    },
  },
  { files: ['packages/ui/**', 'apps/web/**'], extends: [hooks.configs.flat.recommended] },
  {
    files: ['**/*.js'],
    languageOptions: { globals: { self: 'readonly', caches: 'readonly', fetch: 'readonly', URL: 'readonly', location: 'readonly' } },
  },
  forbid(['packages/engine/**'], ['@bhed/*', 'node:*', 'react*'], 'The engine is pure and depends on nothing.'),
  forbid(
    ['packages/content/**', 'packages/i18n/**', 'packages/solver/**'],
    ['@bhed/ui', '@bhed/server', '@bhed/web', 'react*'],
    'Lower layers do not know about screens or servers.',
  ),
  forbid(
    ['packages/ui/**', 'apps/web/src/**'],
    ['@bhed/solver', '@bhed/content/all', '**/private/**', '**/server/**', 'node:*'],
    'Solutions and server code never reach the browser.',
  ),
)
