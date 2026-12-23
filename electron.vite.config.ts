import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    build: {
      externalizeDeps: {
        include: ['better-sqlite3', 'koffi']
      },
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/main/index.ts')
        }
      }
    }
  },
  preload: {
    build: {
      // Bundle local shared modules inline and emit CommonJS (.cjs) so
      // Electron BrowserWindow with `sandbox: true` can load preload safely.
      externalizeDeps: false,
      rollupOptions: {
        external: ['electron'],
        input: {
          index: resolve(__dirname, 'src/preload/index.ts')
        },
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs'
        }
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          widget: resolve(__dirname, 'src/renderer/widget.html'),
          popover: resolve(__dirname, 'src/renderer/popover.html'),
          dismiss: resolve(__dirname, 'src/renderer/dismiss.html')
        }
      }
    }
  }
})
