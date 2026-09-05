/// <reference types="nativewind/types" />

// TypeScript 6 rejects a side-effect import of a module it has no declaration
// for. `import './global.css'` in App.tsx is how NativeWind's Tailwind entry is
// pulled in; Metro handles it, TS just needs to know the shape.
declare module '*.css';
