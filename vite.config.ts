import { copyFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index' },
    sourcemap: true,
    minify: false,
    rollupOptions: {
      // Nothing from node_modules is bundled. Two copies of ProseMirror on one
      // page break the editor, and the app should decide which version it uses.
      external: (id) => !id.startsWith('.') && !id.startsWith('/') && !id.includes('/src/'),
      // Lets the component be imported from a Next.js server component.
      output: { banner: "'use client';" },
    },
  },
  plugins: [
    {
      name: 'copy-style',
      apply: 'build',
      closeBundle() {
        copyFileSync('src/style.css', 'dist/style.css')
        // Recent TypeScript versions also check imports that have no types.
        writeFileSync('dist/style.css.d.ts', 'export {}\n')
      },
    },
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
  },
})
