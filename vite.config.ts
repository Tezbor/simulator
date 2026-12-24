import { defineConfig } from 'vite';

// A static site: everything runs in the player's browser. `base: './'` keeps the build
// working from any path (S3 + CloudFront, a preview link, a file opened from disk).
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
  server: { host: true, port: 5183 },
  preview: { host: true, port: 5184 },
});
