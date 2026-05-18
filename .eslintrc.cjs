module.exports = {
  root: true,
  env: { browser: true, node: true, es2022: true },
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2022, sourceType: 'module', ecmaFeatures: { jsx: true } },
  extends: ['eslint:recommended'],
  ignorePatterns: ['out', 'release', 'node_modules', '*.cjs', '*.config.ts'],
  rules: {
    'no-console': 'off',
    'no-unused-vars': 'off',
    'no-undef': 'off'
  },
  overrides: [
    {
      files: ['src/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              { name: 'fs', message: 'Renderer cannot import Node fs. Use IPC.' },
              { name: 'child_process', message: 'Renderer cannot spawn processes. Use IPC.' },
              { name: 'electron', importNames: ['app', 'ipcMain', 'BrowserWindow', 'Tray', 'Menu', 'utilityProcess'], message: 'Use contextBridge from preload.' }
            ],
            patterns: ['fs/*', 'node:*']
          }
        ]
      }
    }
  ]
}
