/**
 * Build-time gate for temporary testing & GM utilities.
 * `import.meta.env.DEV` evaluates to `false` in production `vite build` bundles,
 * allowing Rollup/Rolldown to tree-shake GM tools completely out of release builds.
 */
export const ENABLE_DEV_GM = import.meta.env.DEV;
