import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

export default defineConfig({
  root: resolve(__dirname),
  base: '/',
  plugins: [react()],
  css: {
    postcss: {
      plugins: [
        tailwindcss({
          darkMode: 'class',
          content: [resolve(__dirname, 'index.html'), resolve(__dirname, 'src/**/*.{ts,tsx}')],
          theme: {
            extend: {
              colors: {
                canvas: 'var(--surface-canvas)',
                surface: 'var(--surface-card)',
                'surface-muted': 'var(--surface-muted)',
                'surface-elevated': 'var(--surface-elevated)',
                accent: {
                  DEFAULT: 'var(--accent-primary)',
                  hover: 'var(--accent-hover)',
                  soft: 'var(--accent-soft-bg)',
                  'soft-ink': 'var(--accent-soft-text)'
                },
                ink: {
                  DEFAULT: 'var(--text-primary)',
                  secondary: 'var(--text-secondary)',
                  muted: 'var(--text-muted)',
                  'on-accent': 'var(--text-on-accent)'
                },
                line: {
                  subtle: 'var(--border-subtle)',
                  strong: 'var(--border-strong)',
                  accent: 'var(--border-accent)'
                },
                status: {
                  'success-bg': 'var(--status-success-bg)',
                  'success-ink': 'var(--status-success-text)',
                  'success-border': 'var(--status-success-border)',
                  'success-solid': 'var(--status-success-solid)',
                  'warn-bg': 'var(--status-warning-bg)',
                  'warn-ink': 'var(--status-warning-text)',
                  'warn-border': 'var(--status-warning-border)'
                }
              },
              fontFamily: {
                sans: [
                  "'Segoe UI Variable'",
                  "'Segoe UI'",
                  'system-ui',
                  '-apple-system',
                  'BlinkMacSystemFont',
                  'sans-serif'
                ],
                mono: [
                  "'Cascadia Mono'",
                  "'Consolas'",
                  'ui-monospace',
                  'SFMono-Regular',
                  'Menlo',
                  'monospace'
                ]
              }
            }
          },
          plugins: []
        }),
        autoprefixer()
      ]
    }
  },
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true
  }
})
