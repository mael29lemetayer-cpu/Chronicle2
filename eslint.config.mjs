import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'android-shell/**/*', 'src/**/*', 'server.ts'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
