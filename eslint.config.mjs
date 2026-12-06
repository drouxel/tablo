import eslint from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import angularConfiguration from './apps/web/eslint.angular.mjs';

const sourceFiles = ['packages/**/*.ts', 'apps/api/**/*.ts'];
const testFiles = ['**/*.test.ts', '**/test-support/**/*.ts'];
const configurationFiles = ['**/vitest.config.ts'];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/.angular/**',
      '**/node_modules/**',
      'architecture-technique-tournoi-tt/**',
      'product-backlog-tournoi-tt/**',
    ],
  },
  eslint.configs.recommended,
  ...angularConfiguration,
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    files: sourceFiles,
    extends: [tseslint.configs.recommendedTypeChecked, sonarjs.configs.recommended],
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      complexity: ['error', 10],
      'max-lines-per-function': ['error', { max: 30, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: ['variable', 'parameter', 'classProperty', 'typeProperty'],
          types: ['boolean'],
          format: ['PascalCase'],
          prefix: ['is', 'has', 'can', 'should'],
        },
      ],
    },
  },
  {
    files: sourceFiles,
    plugins: { boundaries },
    settings: {
      'import/resolver': {
        typescript: {
          project: ['packages/*/tsconfig.json', 'apps/api/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        },
      },
      'boundaries/elements': [
        { type: 'domain', pattern: 'packages/domain' },
        { type: 'application', pattern: 'packages/application' },
        { type: 'contracts', pattern: 'packages/contracts' },
        { type: 'api', pattern: 'apps/api' },
      ],
      'boundaries/files': [
        { pattern: testFiles, category: 'test' },
        { pattern: configurationFiles, category: 'configuration' },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          checkAllOrigins: true,
          policies: [
            {
              from: { element: { type: 'domain' } },
              allow: { to: { element: { type: 'domain' } } },
            },
            {
              from: { element: { type: 'application' } },
              allow: { to: { element: { types: ['application', 'domain'] } } },
            },
            {
              from: { element: { type: 'contracts' } },
              allow: { to: { element: { type: 'contracts' } } },
            },
            {
              from: { element: { type: 'api' } },
              allow: { to: { element: { types: ['api', 'application', 'domain', 'contracts'] } } },
            },
            {
              from: { element: { types: ['contracts', 'api'] } },
              allow: { to: { origin: ['external', 'core'] } },
            },
            {
              from: { file: { categories: ['test', 'configuration'] } },
              allow: { to: { origin: ['external', 'core'] } },
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/contracts/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zod',
              message:
                "Importer depuis 'zod/mini' avec des imports nommés pour garder le bundle mobile léger.",
            },
            {
              name: 'zod/mini',
              importNames: ['z'],
              allowTypeImports: true,
              message:
                "Utiliser des imports nommés (object, uuid, ...) : l'espace de noms 'z' n'est pas élagué.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/api/src/infrastructure/database/database-schema.ts'],
    rules: { '@typescript-eslint/naming-convention': 'off' },
  },
  {
    files: ['apps/api/src/infrastructure/database/migrations/*.ts'],
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    files: testFiles,
    rules: {
      'max-lines-per-function': 'off',
      'sonarjs/no-duplicate-string': 'off',
      'sonarjs/no-clear-text-protocols': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
);
