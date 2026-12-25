import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'node_modules/**/*',
      '.android/**/*',
      '.gradle/**/*',
      '.gemini/**/*',
      '.superpowers/**/*',
      'upload/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
