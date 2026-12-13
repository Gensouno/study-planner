import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { createServer } from 'vite'
import { buildBlankState, createAssignmentsForGroup } from '../src/lib/seed'
import type { TaskGroup } from '../src/types'
import { localPlanApi } from '../scripts/local-plan-api.mjs'

it('serves the same versioned tables to browser and CLI, without a live relay or scheduling gates', async () => {
  const root = mkdtempSync(join(tmpdir(), 'study-planner-http-'))
  const data = join(root, 'tables')
  vi.stubEnv('STUDY_PLANNER_DATA_DIR', data)
  const server = await createServer({
    configFile: false, plugins: [localPlanApi()], cacheDir: join(root, 'cache'),
    optimizeDeps: { noDiscovery: true }, server: { watch: null, hmr: false, host: '127.0.0.1' },
  })
  try {
    await server.listen(0)
    const address = server.httpServer!.address()
    if (!address || typeof address === 'string') throw new Error('未获取测试端口')
    const origin = `http://127.0.0.1:${address.port}`
    const url = origin + '/api/local-plan'
    const { token } = JSON.parse(readFileSync(join(tmpdir(), `study-planner-api-${process.getuid?.() ?? 'local'}`, `${address.port}.json`), 'utf8'))
    const call = async (path: string, body?: unknown) => {
      const headers = path.startsWith('/browser/')
        ? { origin, 'sec-fetch-site': 'same-origin' } : { authorization: `Bearer ${token}` }
      const response = await fetch(url + path, {
        method: body ? 'POST' : 'GET', headers: { ...headers, 'Content-Type': 'application/json' } as HeadersInit,
        body: body ? JSON.stringify(body) : undefined,
      })
      return { status: response.status, ...(await response.json()) }
    }
    const read = () => call('')
    const batch = (body: unknown) => call('/batch', body)
    expect((await fetch(url)).status).toBe(401)
    expect((await fetch(url + '/browser/write', { method: 'POST', headers: { origin: 'https://test.invalid' } })).status).toBe(403)
    expect((await call('/browser/read', {})).missing).toBe(true)
    const state = buildBlankState()
    state.guestModified = true
    const groups: TaskGroup[] = ['课一', '课二'].map((title, index) => ({
      id: 'group-' + index, title, subject: '概率论', priority: 3, quantity: 1, unitMinutes: 25,
      targetDate: '', dueDate: '', countInStats: true, prerequisiteGroupIds: index === 1 ? ['group-0'] : [],
    }))
    state.taskGroups = groups
    state.assignments = groups.map(group => createAssignmentsForGroup(group)[0])
    expect((await call('/browser/initialize', { state: { ...state, templateKind: 'demo' } })).status).toBe(422)
    expect(existsSync(data)).toBe(false)
    const first = await call('/browser/initialize', { state })
    expect(first.status, first.error).toBe(200)
    // A short lock from the other window is not a stale data revision.
    const lock = join(data, '.写入锁')
    symlinkSync(String(process.pid), lock)
    const waiting = call('/browser/read', { revision: first.revision })
    await new Promise(resolve => setTimeout(resolve, 60))
    unlinkSync(lock)
    expect(await waiting).toMatchObject({ status: 200, revision: first.revision })
    const { revision, today, tasks } = await read()
    expect(first.revision).toBe(revision)
    expect((await call('/browser/initialize', { state })).status).toBe(409)
    const input = {
      revision, tasks: [...tasks.map((t: { id: string }) => ({ id: t.id, scheduledDate: today })),
        { id: 'single', title: '独立任务', estimatedMinutes: 5000, prerequisiteTaskIds: [tasks[0].id] }],
      days: [{ date: today, availableMinutes: 0 }], settings: { planName: '调整后计划' },
      goals: [{ title: '网课', linkedTaskGroupIds: ['group-1'], linkedAssignmentIds: ['single'] }],
    }
    expect((await batch({ ...input, tasks: [...input.tasks, input.tasks[0]] })).status).toBe(422)
    const preview = await batch({ ...input, preview: true })
    expect(preview.status, preview.error).toBe(200)
    expect(preview.applied).toBe(false)
    expect(preview.moves).toHaveLength(2)
    expect((await read()).revision).toBe(revision)
    const applied = await batch(input)
    expect(applied.applied, applied.error).toBe(true)
    expect((await batch(input)).status).toBe(409)
    expect((await call('/browser/write', { revision, state })).status).toBe(409)
    const saved = (await call('/browser/read', { revision })).state
    expect(saved.assignments.map((t: { scheduledDate?: string }) => t.scheduledDate)).toEqual([today, today, undefined])
    expect(saved.taskGroups).toHaveLength(2)
    expect(saved.acceptedConstraintExceptions).toEqual([])
    expect(saved.planVersions.at(-1).reason).toBe('本地接口批量修改')
    const plan = { name: '专题', subject: '数据结构', goal: { title: '完成专题', latestDate: '2030-01-16' },
      groups: [{ title: '专题 3.1', tasks: [{ title: '王道课程', scheduledDate: today, estimatedMinutes: 15 }, { title: '王道习题', estimatedMinutes: 25 }] }] }
    const added = await batch({ revision: applied.revision, newPlan: plan })
    expect(added.added).toEqual({ tasks: 2, groups: 1 })
    expect((await batch({ revision: added.revision, newPlan: plan })).status).toBe(422)
    const file = join(data, '任务.csv')
    writeFileSync(file, readFileSync(file, 'utf8').replace('独立任务', '外部改名'))
    const changed = await read()
    expect(changed.tasks[2].title).toBe('外部改名')
    expect((await call('/browser/read', { revision: changed.revision })).state).toBeUndefined()
    expect((await call('/browser/history', {})).history).toHaveLength(4)
    writeFileSync(file, '错误表头')
    const broken = await call('/browser/read', {})
    expect(broken.status).toBe(422)
    expect((await call('/browser/restore', { revision: broken.revision, id: first.revision })).state.assignments).toHaveLength(2)
  } finally {
    await server.close()
    vi.unstubAllEnvs()
    rmSync(root, { recursive: true })
  }
}, 15000)
