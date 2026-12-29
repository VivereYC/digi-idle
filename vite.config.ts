import path from 'node:path'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? '/digi-idle/' : '/',
  devtools: false,
  plugins: [svelte(), tailwindcss()],
  resolve: {
    alias: {
      '@core': path.resolve(import.meta.dirname, 'src/core'),
      '@game': path.resolve(import.meta.dirname, 'src/game'),
      '@ui': path.resolve(import.meta.dirname, 'src/ui'),
    },
  },
})
