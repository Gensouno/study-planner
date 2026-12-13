import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const host = '127.0.0.1'
const port = Number(process.env.STUDY_PLANNER_ACTIVATED_PORT ?? '5186')
process.env.STUDY_PLANNER_AUTOSTOP = '1'

const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  mode: 'local-api',
  server: { host, port, strictPort: true, open: false, hmr: false, watch: null },
})

try {
  if (!vite.httpServer) throw new Error('学习计划服务未创建 HTTP 监听器。')
  const ready = once(vite.httpServer, 'listening')
  vite.httpServer.listen({ fd: 3 })
  await ready
  const bound = vite.httpServer.address()
  if (!bound || typeof bound === 'string' || bound.address !== host || bound.port !== port) {
    throw new Error(`学习计划服务需要接收 ${host}:${port} 的本机监听端口。`)
  }
  console.log(`学习计划已按需启动：http://${host}:${port}/`)
} catch (error) {
  await vite.close()
  throw error
}
