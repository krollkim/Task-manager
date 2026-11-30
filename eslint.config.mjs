// ESLint 9 flat config (ESLint 9 no longer reads .eslintrc.json). Built from the installed
// eslint-config-next presets: Next + React + hooks + a11y (core-web-vitals) and typescript-eslint.
// Run: npm run lint  (= eslint .)
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Pre-migration Express/Vite trees and docs — not part of the Next app
    'server/**',
    'client/**',
    'docs/**',
    'public/**',
  ]),
]);
