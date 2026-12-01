import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import stylex from '@stylexjs/unplugin'

export default defineConfig(({ command }) => {
  const isDev = command === 'serve'
  return {
    resolve: {
      tsconfigPaths: true,
      alias: {
        '@astryxdesign/theme-neutral/built': fileURLToPath(
          new URL('./src/theme/neutralRuntimeStub.ts', import.meta.url),
        ),
      },
    },
    plugins: [
      {
        ...stylex.vite({
          useCSSLayers: true,
          dev: isDev,
          runtimeInjection: false,
        }),
        enforce: 'pre',
      },
      cloudflare({
        viteEnvironment: {
          name: 'ssr',
        },
      }),
      tanstackStart(),
      viteReact(),
    ],
  }
})
