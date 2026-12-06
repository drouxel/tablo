import { build } from 'esbuild';

const bundleOnlyWorkspacePackages = {
  name: 'bundle-only-workspace-packages',
  setup(esbuild) {
    esbuild.onResolve({ filter: /^[^./]/ }, (resolveArguments) => {
      const isEntryPoint = resolveArguments.kind === 'entry-point';
      const isWorkspacePackage = resolveArguments.path.startsWith('@tablo/');
      return isEntryPoint || isWorkspacePackage
        ? undefined
        : { path: resolveArguments.path, external: true };
    });
  },
};

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  plugins: [bundleOnlyWorkspacePackages],
});
