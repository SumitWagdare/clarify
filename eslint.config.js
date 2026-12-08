import reactPlugin from 'eslint-plugin-react';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**'
    ]
  },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      react: reactPlugin
    },
    settings: {
      react: {
        version: '18.3'
      }
    },
    rules: {
      'react/no-danger': 'error',
      'react/no-danger-with-children': 'error',
      'react/jsx-no-target-blank': 'error',
      'react/forbid-dom-props': [
        'error',
        {
          forbid: [
            {
              propName: 'style',
              message: 'Inline style props are disallowed to preserve strict CSP; use CSS classes.'
            }
          ]
        }
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'localStorage',
          message: 'Persistent browser storage is disallowed; state must stay in React memory only.'
        },
        {
          name: 'sessionStorage',
          message: 'Persistent browser storage is disallowed; state must stay in React memory only.'
        }
      ],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_'
        }
      ]
    }
  }
);
