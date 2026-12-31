// ESLint 平铺配置：JS 推荐规则 + typescript-eslint 推荐规则 + React Hooks 两条经典规则；排版交给 Prettier（eslint-config-prettier 关掉冲突规则）。
// 与 server/eslint.config.js 保持一致，只多了 React Native 需要的部分。
const js = require('@eslint/js');
const prettier = require('eslint-config-prettier');
const globals = require('globals');
const reactHooks = require('eslint-plugin-react-hooks');
const tseslint = require('typescript-eslint');

module.exports = tseslint.config(
  { ignores: ['node_modules/', 'android/', 'ios/', '.expo/', 'dist/', 'dist-web/', 'web-build/', 'patches/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, __DEV__: 'readonly' } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // 只开经典两条；react-hooks v7 的 recommended 还带一批 React Compiler 规则，本工程没用 Compiler
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // 下划线开头的参数 / 变量 / 解构剩余是故意不用的（如 `({ total: _t, ...e })`）
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      // FlashList 统一从 src/components/ReanimatedFlashList 取（默认关掉 maintainVisibleContentPosition，否则列表一打开就不在顶部）
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@shopify/flash-list',
              importNames: ['FlashList', 'AnimatedFlashList'],
              message: '用 src/components/ReanimatedFlashList 的 ReanimatedFlashList / AppFlashList（默认关掉 maintainVisibleContentPosition）',
            },
          ],
          patterns: [
            {
              group: ['**/packages/**'],
              message: '共享包一律用包名引（@quirk/core、@quirk/data 等），不用相对路径进 packages/',
            },
          ],
        },
      ],
    },
  },
  {
    // 页面 / 组件 / 导航只从 @quirk/data（入口、queries、models、repositories、state）和 src/upload 拿数据，不直接引 @quirk/data/api/*、@quirk/data/urql/*
    // （Document、mappers、graphqlClient、urql 客户端都在数据层里面）。同一条规则要把上面 FlashList 的限制一起写上，后面的块会整条覆盖。
    // 例外：upload/（上传队列直接用上传相关的 Document）、App.tsx（令牌、urql Provider）、platform/（宿主接线）
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/components/ReanimatedFlashList.ts', 'src/upload/**', 'src/App.tsx', 'src/platform/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@shopify/flash-list',
              importNames: ['FlashList', 'AnimatedFlashList'],
              message: '用 src/components/ReanimatedFlashList 的 ReanimatedFlashList / AppFlashList（默认关掉 maintainVisibleContentPosition）',
            },
          ],
          patterns: [
            {
              group: ['@quirk/data/api', '@quirk/data/api/**', '@quirk/data/urql', '@quirk/data/urql/**'],
              message: '页面只从 @quirk/data 的出口 / @quirk/data/queries / @quirk/data/models 拿数据；要新的查询就在 packages/data/queries 加一个',
            },
            {
              group: ['**/packages/**'],
              message: '共享包一律用包名引（@quirk/core、@quirk/data 等），不用相对路径进 packages/',
            },
          ],
        },
      ],
    },
  },
  {
    // FlashList 唯一的入口，允许直接引
    files: ['src/components/ReanimatedFlashList.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // 输入框统一走 components/AppTextInput（聚焦就藏占位字、空值时光标靠左）
    // （以前同一块里还有一条「社区状态只经 communityStore 改」，2026-12-05 社区删除后去掉）
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/components/AppTextInput.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXOpeningElement[name.name='TextInput']",
          message: '用 components/AppTextInput 代替 react-native 的 TextInput（类型和 ref 仍写 TextInput）',
        },
        {
          // 引用每次渲染都换，聚焦期间就会一直重跑；里面有请求就是死循环（2026-12-24 积分页一秒十一次）
          selector: 'CallExpression[callee.name=/^use(Screen)?FocusEffect$/] > :matches(ArrowFunctionExpression, FunctionExpression).arguments',
          message: '回调要引用稳定：用 useCallback 包住，或放到组件外面',
        },
      ],
    },
  },
  {
    // 网页版 Safari 没有这两个全局，直接调用会抛 ReferenceError、整页白屏（2026-12-15 主页卡死）；统一走 utils/idleCallback 的 scheduleIdle
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/utils/idleCallback.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'requestIdleCallback', message: '用 src/utils/idleCallback 的 scheduleIdle（Safari 没有 requestIdleCallback）' },
        { name: 'cancelIdleCallback', message: '用 scheduleIdle 返回的取消函数（Safari 没有 cancelIdleCallback）' },
      ],
    },
  },
  {
    // Node 端脚本与配置文件（CommonJS / ESM 混用）
    files: ['scripts/**/*.{js,mjs,cjs}', '*.config.js', 'babel.config.js', 'metro.config.js'],
    languageOptions: { globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
);
