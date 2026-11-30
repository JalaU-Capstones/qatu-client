import { defineConfig, loadEnv } from 'vite';
import istanbul from 'vite-plugin-istanbul';

export default defineConfig(({ mode }) => {
  const coverageEnabled = loadEnv(mode, '.', 'VITE_').VITE_COVERAGE === 'true';
  const plugins = coverageEnabled
    ? [
        istanbul({
          include: ['src/**/*.js'],
          exclude: ['node_modules', 'src/**/*.spec.js', 'src/testing/**'],
          extension: ['.js'],
          requireEnv: true,
        }),
      ]
    : [];

  return {
    root: '.',
    base: '/',
    plugins,
    server: {
      port: 5173,
      watch: {
        ignored: ['**/node_modules/**', '**/.git/**', '**/coverage/**'],
      },
      proxy: {
        // API (existing)
        '/v1': 'http://localhost:3000',
        // Storage (ADR-019 Phase 2) — resolve to Supabase CLI on host.
        // Paths are preserved: /avatars/u/f.png -> http://localhost:54321/storage/v1/object/public/avatars/u/f.png
        '/avatars': {
          target: 'http://localhost:54321/storage/v1/object/public',
          changeOrigin: true,
        },
        '/product-images': {
          target: 'http://localhost:54321/storage/v1/object/public',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 750,
      sourcemap: coverageEnabled ? 'hidden' : false,
    },
  };
});
