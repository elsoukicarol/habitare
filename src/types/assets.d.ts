// Ambient declarations for bundled binary assets imported via ES `import`.
// Metro resolves these to an asset module id (number) at bundle time.
declare module '*.ttf' {
  const asset: number;
  export default asset;
}

declare module '*.otf' {
  const asset: number;
  export default asset;
}
