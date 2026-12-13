import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { localWindowLifecycle } from './local-window-lifecycle.mjs'
import { createTableStore } from './plan-tables.mjs'

const base = '/api/local-plan'
// Full IndexedDB snapshots include both sides of each plan version.
const maximumBodyBytes = 128 * 1024 * 1024

function send(response, status, body) {
  if (response.destroyed || response.writableEnded) return
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw new Error('请使用 application/json。')
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    bytes += chunk.length
    if (bytes > maximumBodyBytes) throw new Error('完整计划超过 128 MB，未保存。')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

// The other app may be finishing a commit. Only retry lock acquisition;
// a genuine version mismatch must reach the user with the draft intact.
async function whenAvailable(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return operation() }
    catch (error) {
      if (error.code !== 'TABLE_BUSY' || attempt >= 12) throw error
      await delay(100)
    }
  }
}

export function localPlanApi() {
  const managed = process.env.STUDY_PLANNER_AUTOSTOP === '1'
  const directory = process.env.STUDY_PLANNER_DATA_DIR || join(homedir(), 'Downloads', '学习计划数据')
  const store = createTableStore(directory)
  return {
    name: 'study-planner-local-api',
    transformIndexHtml() {
      if (!managed) return
      return [{
        tag: 'script', injectTo: 'head',
        children: `let localPlannerWindow = new EventSource('${base}/browser/window'); window.addEventListener('pagehide', () => localPlannerWindow.close()); window.addEventListener('pageshow', event => { if (event.persisted) localPlannerWindow = new EventSource('${base}/browser/window'); });`,
      }]
    },
    configureServer(server) {
      const httpServer = server.httpServer
      if (!httpServer || server.config.server.host !== '127.0.0.1' || server.config.server.https) {
        throw new Error('学习计划接口需要通过 npm run local 在 IPv4 回环地址启动。')
      }
      const token = randomUUID()
      let lifecycle
      httpServer.on('listening', () => {
        const port = httpServer.address().port
        const credentials = join(tmpdir(), `study-planner-api-${process.getuid?.() ?? 'local'}`)
        mkdirSync(credentials, { recursive: true, mode: 0o700 })
        chmodSync(credentials, 0o700)
        const temporary = join(credentials, `${token}.json`)
        writeFileSync(temporary, JSON.stringify({ url: `http://127.0.0.1:${port}${base}`, token }), { mode: 0o600, flag: 'wx' })
        renameSync(temporary, join(credentials, `${port}.json`))
        if (managed && !lifecycle) {
          lifecycle = localWindowLifecycle({ idleMs: 12_000, onIdle: () => {
            console.log('学习计划窗口已关闭，停止本地服务。')
            setTimeout(() => process.exit(0), 2_000).unref()
            void server.close().then(() => process.exit(0), () => process.exit(1))
          } })
        }
      })

      async function handle(request, response) {
        const { method, headers } = request
        const host = headers.host ?? ''
        const port = httpServer.address()?.port
        const path = request.url?.split('?')[0]
        if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return send(response, 403, { error: '仅可在本机访问。' })

        if (path === `${base}/browser/window`) {
          if (method !== 'GET' || headers['sec-fetch-site'] !== 'same-origin' || !lifecycle) {
            return send(response, 403, { error: '此连接仅用于本地学习计划窗口。' })
          }
          lifecycle.connect(response)
          return
        }

        if (path.startsWith(`${base}/browser/`)) {
          if (method !== 'POST' || headers.origin !== `http://${host}` || headers['sec-fetch-site'] !== 'same-origin') {
            return send(response, 403, { error: '仅可由本地版页面连接。' })
          }
          const { revision, state, id } = await readJson(request)
          const action = path.slice((base + '/browser/').length)
          if (action === 'read') return send(response, 200, { ...await whenAvailable(() => store.read(revision)), directory })
          if (action === 'history') return send(response, 200, { history: await whenAvailable(() => store.history()) })
          if (action === 'restore') return send(response, 200, await whenAvailable(() => store.restore(revision, id)))
          if (action === 'initialize' || action === 'write') {
            if (action === 'initialize') {
              if (state.templateKind === 'demo' || state.templateKind === 'tutorial' || !state.guestModified || !state.assignments?.length) {
                return send(response, 422, { error: '没有可迁移的个人计划，未创建表格。' })
              }
              return send(response, 200, { ...store.initialize(state), directory })
            }
            const saved = await whenAvailable(() => store.write(revision, state))
            return send(response, 200, { revision: saved.revision })
          }
          return send(response, 404, { error: '未找到接口。' })
        }

        if (headers.origin || headers['sec-fetch-site'] || headers.authorization !== `Bearer ${token}`) {
          return send(response, 401, { error: '需要本机命令行凭据。' })
        }
        lifecycle?.track(response)
        if (method === 'GET' && path === `${base}/status`) return send(response, 200, { managed })
        const isRead = method === 'GET' && path === base
        const isWrite = method === 'POST' && path === `${base}/batch`
        if (!isRead && !isWrite) return send(response, 404, { error: '未找到接口。' })
        const body = isWrite ? await readJson(request) : undefined
        const { revision, state } = await whenAvailable(() => store.read())
        if (!state) return send(response, 409, { error: '请先从原来的「学习计划」应用迁移个人计划。' })
        if (isRead) {
          const { schemaVersion, dataRevision, updatedAt, settings, dayConfigs, assignments, taskGroups, goals, calendarConstraints, timer } = state
          const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
          return send(response, 200, {
            revision, schemaVersion, dataRevision, updatedAt, today, space: 'guest', directory,
            settings, days: dayConfigs, tasks: assignments, groups: taskGroups, goals, constraints: calendarConstraints, timer,
          })
        }

        const { parseLocalPlanBatch, prepareLocalPlanBatch } = await server.ssrLoadModule('/src/lib/local-plan-batch.ts')
        const parsed = parseLocalPlanBatch(body)
        if (!parsed.success) return send(response, 422, { error: '批量修改格式无效。', issues: parsed.error.issues.slice(0, 20) })
        if (parsed.data.revision !== revision) return send(response, 409, { error: '表格已变化，请重新读取后提交。' })
        let prepared
        try { prepared = prepareLocalPlanBatch(state, parsed.data) }
        catch (error) { return send(response, 422, { error: error.message }) }
        const { next, summary } = prepared
        if (parsed.data.preview || next === state) return send(response, 200, { ...summary, applied: false, revision })
        const saved = await whenAvailable(() => store.write(revision, next))
        return send(response, 200, { ...summary, applied: true, revision: saved.revision })
      }

      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0]
        if (path !== base && !path?.startsWith(`${base}/`)) { next(); return }
        void handle(request, response).catch(error => send(response, error.status ?? 400, { error: error.message, revision: error.revision }))
      })
    },
  }
}
