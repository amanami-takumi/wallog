// ESLint 9 flat config.
// 'next lint' was removed in Next.js 16, so linting now runs through the ESLint CLI.
// Requires eslint-config-next >= 16 (it exports a flat-config array; 15.0.3 exported a
// legacy config object, which flat config cannot consume).
const eslintConfigNext = require('eslint-config-next');

module.exports = [
  ...eslintConfigNext,
  {
    rules: {
      // 既存コードに既存の違反があるため、まず baseline を保つ（新規ルールは追加しない）
    },
  },
];
