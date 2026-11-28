// TypeScript 6 checks side-effect imports (noUncheckedSideEffectImports);
// Next.js handles global stylesheets like `import './globals.css'` at build time.
declare module '*.css';
