import angular from 'angular-eslint';
import { defineConfig } from 'eslint/config';
import { join } from 'node:path';
import tseslint from 'typescript-eslint';

const typeScriptFiles = ['apps/web/**/*.ts'];
const templateFiles = ['apps/web/**/*.html'];
const testFiles = ['apps/web/**/*.test.ts', 'apps/web/**/*.test-support.ts'];

export default defineConfig(
  {
    files: typeScriptFiles,
    extends: [tseslint.configs.recommendedTypeChecked, angular.configs.tsRecommended],
    languageOptions: {
      parserOptions: {
        project: [
          join(import.meta.dirname, 'tsconfig.app.json'),
          join(import.meta.dirname, 'tsconfig.spec.json'),
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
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
    files: testFiles,
    rules: {
      'max-lines-per-function': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: templateFiles,
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
  },
);
