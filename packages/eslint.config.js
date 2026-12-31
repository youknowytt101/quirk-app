// 共享包（packages/*）的 ESLint 平铺配置：和 app/eslint.config.js 同一套基础规则，去掉 app 专属的页面 / 组件限制。
// 包的分层和平台规则（不引 app、只按依赖方向引别的包、平台库只在有 .web 分叉的文件里用）由 app/scripts/check-packages.mjs 检查。
const js = require('@eslint/js');
const prettier = require('eslint-config-prettier');
const globals = require('globals');
const reactHooks = require('eslint-plugin-react-hooks');
const tseslint = require('typescript-eslint');

module.exports = tseslint.config(
  { ignores: ['**/node_modules/', 'data/api/documents/reference*.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, __DEV__: 'readonly' } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      'no-restricted-syntax': [
        'error',
        {
          // 引用每次渲染都换，聚焦期间就会一直重跑；里面有请求就是死循环（2026-12-24 积分页一秒十一次）
          selector: 'CallExpression[callee.name=/^use(Screen)?FocusEffect$/] > :matches(ArrowFunctionExpression, FunctionExpression).arguments',
          message: '回调要引用稳定：用 useCallback 包住，或放到组件外面',
        },
      ],
    },
  },
  {
    files: ['eslint.config.js'],
    languageOptions: { globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
);
