import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const createLucideIconMap = (): Map<string, string> => {
  const map = new Map<string, string>()
  try {
    const entryPath = path.resolve(import.meta.dirname, 'node_modules/lucide-react/dist/esm/lucide-react.mjs')
    const content = fs.readFileSync(entryPath, 'utf8')
    for (const line of content.split('\n')) {
      const m = line.match(/^export\s+\{([^}]+)\}\s+from\s+'\.\/icons\/([^']+)';/)
      if (!m) continue
      const iconFile = m[2]
      for (const part of m[1].split(',')) {
        const asMatch = part.match(/default\s+as\s+([A-Za-z0-9_]+)/)
        if (asMatch) map.set(asMatch[1], iconFile)
      }
    }
  } catch {
    // Fallback gracefully if lucide-react structure differs
  }
  return map
}

const lucideModularImports = (): Plugin => {
  const iconMap = createLucideIconMap()
  const importRe = /import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"];?/g

  return {
    name: 'resq-lucide-modular-imports',
    apply: 'serve',
    transform(code, id) {
      if (iconMap.size === 0) return null
      if (!id.includes('/src/') && !id.includes('\\src\\')) return null
      if (!code.includes('lucide-react')) return null

      let changed = false
      const transformed = code.replace(importRe, (fullMatch, specifiers: string) => {
        const parts = specifiers
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
        if (parts.length === 0) return fullMatch

        const rewritten: string[] = []
        const remaining: string[] = []

        for (const spec of parts) {
          if (spec.startsWith('type ')) {
            remaining.push(spec)
            continue
          }
          const aliasMatch = spec.match(/^([A-Za-z0-9_]+)(?:\s+as\s+([A-Za-z0-9_]+))?$/)
          if (!aliasMatch) {
            remaining.push(spec)
            continue
          }
          const importedName = aliasMatch[1]
          const localName = aliasMatch[2] || importedName
          const iconFile = iconMap.get(importedName)
          if (!iconFile) {
            remaining.push(spec)
            continue
          }
          rewritten.push(`import ${localName} from 'lucide-react/dist/esm/icons/${iconFile}';`)
        }

        if (rewritten.length === 0) return fullMatch
        changed = true
        if (remaining.length > 0) {
          rewritten.push(`import { ${remaining.join(', ')} } from 'lucide-react';`)
        }
        return rewritten.join('\n')
      })

      return changed ? { code: transformed, map: null } : null
    },
  }
}

const previewAssetCachePlugin = (): Plugin => ({
  name: 'resq-preview-asset-cache',
  configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url && req.url.startsWith('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      }
      next()
    })
  },
})

const apiProxy = {
  '/api': 'http://127.0.0.1:5001',
  '/socket.io': {
    target: 'http://127.0.0.1:5001',
    ws: true,
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [lucideModularImports(), previewAssetCachePlugin(), tailwindcss(), react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    cssMinify: true,
    chunkSizeWarningLimit: 500,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/, priority: 30 },
            { name: 'query-vendor', test: /node_modules[\\/]@tanstack[\\/]/, priority: 25 },
            { name: 'motion-vendor', test: /node_modules[\\/]framer-motion[\\/]/, priority: 20 },
            { name: 'map-vendor', test: /node_modules[\\/]leaflet[\\/]/, priority: 20 },
            { name: 'socket-vendor', test: /node_modules[\\/]socket\.io-client[\\/]/, priority: 20 },
            { name: 'icons-vendor', test: /node_modules[\\/]lucide-react[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  preview: {
    host: true,
    proxy: apiProxy,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
  },
  server: {
    host: true,
    allowedHosts: process.env.RESQ_TUNNEL_HOST
      ? [process.env.RESQ_TUNNEL_HOST, '.trycloudflare.com']
      : ['.trycloudflare.com'],
    proxy: apiProxy,
  },
})
