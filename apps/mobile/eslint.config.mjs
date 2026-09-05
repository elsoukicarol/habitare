import expoConfig from 'eslint-config-expo/flat.js';
import tanstackQueryPlugin from '@tanstack/eslint-plugin-query';
import prettier from 'eslint-config-prettier';

/** @type {import('eslint').Linter.Config[]} */
export default [
  ...expoConfig,
  {
    plugins: {
      '@tanstack/query': tanstackQueryPlugin,
    },
    rules: {
      '@tanstack/query/exhaustive-deps': 'error',
      '@tanstack/query/no-rest-destructuring': 'warn',
      '@tanstack/query/stable-query-client': 'error',
      'import/order': [
        'warn',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          pathGroups: [{ pattern: '@/**', group: 'internal' }],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      'react/no-unescaped-entities': 'off',
      // NativeWind's css-interop spreads the `style` prop into a plain object
      // before handing it to the component, and spreading a function yields
      // `{}` — so `style={({ pressed }) => ...}` is silently dropped at
      // runtime. Put the styles on an inner View and use Pressable's
      // children-as-function for the pressed state (see components/ui/Button).
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='style'] > JSXExpressionContainer > ArrowFunctionExpression",
          message:
            'style-as-function is dropped by NativeWind. Use a static style and put the pressed state on an inner View via children-as-function.',
        },
      ],
    },
  },
  prettier,
  {
    ignores: [
      'node_modules',
      '.expo',
      'dist',
      'build',
      'coverage',
      'src/api/types.generated.ts',
      '*.config.js',
      '*.config.mjs',
    ],
  },
];
