import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'

const prefix = '/_planner_offline/'
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
}

export function localOfflineFallback() {
  let available = false
  return {
    name: 'study-planner-offline-fallback',
    configureServer(server) {
      const directory = join(server.config.root, 'dist-local-offline')
      const entry = `${prefix}index.html`
      available = existsSync(join(directory, 'index.html'))
      if (!available) return

      const hash = createHash('sha256')
      const files = new Map()
      for (const file of readdirSync(directory, { recursive: true, withFileTypes: true }).filter(item => item.isFile())) {
        const path = join(file.parentPath, file.name)
        const name = relative(directory, path)
        const url = prefix + name.split('/').map(encodeURIComponent).join('/')
        const body = readFileSync(path)
        hash.update(name).update(body)
        files.set(url, { path, length: statSync(path).size, mime: contentTypes[extname(name)] ?? 'application/octet-stream' })
      }
      const worker = readFileSync(new URL('./local-offline-worker.js', import.meta.url), 'utf8')
      const version = hash.update(worker).digest('hex').slice(0, 16)
      const configuration = { prefix, entry, version, urls: [...files.keys()] }
      const source = `const configuration = ${JSON.stringify(configuration)};\n${worker}`

      server.middlewares.use((request, response, next) => {
        const url = request.url?.split('?')[0]
        if (!url?.startsWith(prefix)) return next()
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          response.writeHead(405, { Allow: 'GET, HEAD' }).end()
          return
        }
        if (url === `${prefix}sw.js`) {
          response.writeHead(200, { 'Content-Type': contentTypes['.js'], 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' })
          response.end(request.method === 'HEAD' ? undefined : source)
          return
        }
        const file = files.get(url)
        if (!file) return response.writeHead(404).end()
        response.writeHead(200, { 'Content-Type': file.mime, 'Content-Length': file.length, 'Cache-Control': 'no-cache' })
        if (request.method === 'HEAD') return response.end()
        const stream = createReadStream(file.path)
        stream.on('error', error => response.destroy(error))
        response.once('close', () => stream.destroy())
        stream.pipe(response)
      })
    },
    transformIndexHtml() {
      if (!available) return
      return [{ tag: 'script', injectTo: 'head', children: `if ('serviceWorker' in navigator) { navigator.serviceWorker.register('${prefix}sw.js', { scope: '/' }).catch(error => console.warn('学习计划离线缓存未就绪', error)); }` }]
    },
  }
}
