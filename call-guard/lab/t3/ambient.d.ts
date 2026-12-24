// Types for what lab/t3 and lab/subjects/t3 import but the repository does not hold (ACCEPTANCE-RC3 #6: test:lab exited 2
// on a clean clone). Nothing here is skipped by the check: when the pinned package IS unpacked in
// lab/subjects/t3/node_modules/@proof-kit/call-guard, tsc resolves those files and these patterns are not used; when it is
// not, the T3 files are checked against this tree's own source, which has the same entries.
declare module '*/@proof-kit/call-guard/dist/src/index.js' { export * from '#cg/src/index.ts'; }
declare module '*/@proof-kit/call-guard/dist/start/index.js' { export * from '#cg/start/index.ts'; }
declare module '*/@proof-kit/call-guard/dist/vault/index.js' { export * from '#cg/vault/index.ts'; }
declare module '*/@proof-kit/call-guard/dist/portable/index.js' { export * from '#cg/portable/index.ts'; }
declare module '*/@proof-kit/call-guard/dist/src/seal.js' { export * from '#cg/src/seal.ts'; }
declare module '*/@proof-kit/call-guard/dist/src/chain/indexer.js' { export * from '#cg/src/chain/indexer.ts'; }
declare module '*/@proof-kit/call-guard/dist/src/core/nullifiers.js' { export * from '#cg/src/core/nullifiers.ts'; }
// `ws` ships no types and @types/ws is not a dependency; lab/t3 uses only its default export, as the global WebSocket.
declare module 'ws' { const WebSocket: typeof globalThis.WebSocket; export default WebSocket; }
