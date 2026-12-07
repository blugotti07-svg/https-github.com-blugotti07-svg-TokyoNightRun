import { defineConfig } from 'vite';

// Keep Three.js in a stable cacheable vendor chunk. The game code changes much
// more frequently than the renderer dependency, so this prevents every gameplay
// update from invalidating the large rendering-library download.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three-vendor';
        }
      }
    },
    chunkSizeWarningLimit: 1200
  }
});
