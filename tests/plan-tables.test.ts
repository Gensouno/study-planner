import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTableStore, decode, encode, rowsOf } from '../scripts/plan-tables.mjs'
import { parseRows } from '../scripts/plan-tables-csv.mjs'
import { buildBlankState } from '../src/lib/seed'
import type { AppState, Assignment, TaskGroup } from '../src/types'

let parent: string
let root: string
let store: ReturnType<typeof createTableStore>
const csv = (name: string) => join(root, name + '.csv')
const text = (name: string) => readFileSync(csv(name), 'utf8')
const now = '2026-12-09T09:30:00.000Z'

function fixture(): AppState {
  const base = buildBlankState()
  const group: TaskGroup = {
    id: '组1', title: '第 1 组', subject: '高等数学', priority: 3, quantity: 1, unitMinutes: 30, targetDate: '',
    dueDate: '', countInStats: true, createdAt: now, status: 'archived', hidden: true, prerequisiteGroupIds: [],
  }
  const task: Assignment = {
    id: '任务1', title: ' 课 "1",第一部分\r\n第 2 行 ', notes: '笔记\n换行', groupId: group.id, subject: group.subject,
    index: 1, estimatedMinutes: 7000, actualMinutes: 10, status: 'partial', progress: 35,
    scheduledDate: '2026-12-09', locked: false, scheduleSource: 'manual', intentStrength: 'manual',
    standalone: false, prerequisiteTaskIds: [], createdAt: now,
    timeEntries: [
      { id: '记1', date: '2026-12-08', createdAt: now, source: 'inferred', countInStatistics: false, minutes: 33 },
      { id: '记2', date: '2026-12-09', createdAt: now, source: 'timer', minutes: 7, updatedAt: now },
    ],
    statusHistory: [{ id: '进度1', date: '2026-12-09', createdAt: now, status: 'partial', progress: 35, source: 'partial' }],
  }
  return {
    ...base, guestModified: true,
    settings: { ...base.settings, customSubjects: ['高等数学', '自学'] },
    taskGroups: [
      group,
      { ...group, title: '兼容', id: '旧组', hiddenStandalone: true, status: 'active' },
      { ...group, title: '空组', id: '空组', quantity: 0, hidden: false, status: 'active', prerequisiteGroupIds: ['组1'] },
    ],
    assignments: [
      task,
      { ...task, id: '任务2', title: '旧独立项', groupId: '旧组', standalone: true, scheduledDate: undefined,
        progress: 0, status: 'todo', statusHistory: [], actualMinutes: 0, timeEntries: [] },
      { ...task, id: '任务3', title: '新独立项', groupId: '', standalone: true, subject: '自学', index: 3,
        progress: 0, status: 'todo', priority: 5, statusHistory: [], actualMinutes: 0, timeEntries: [], prerequisiteTaskIds: ['任务1'] },
    ],
    goals: [{
      id: '成果', title: '完成课程', status: 'active', priority: 3, latestDate: '', createdAt: now, updatedAt: now,
      linkedTaskGroupIds: ['空组', '组1'], linkedAssignmentIds: ['任务3', '任务1'], completionConditions: [
        { id: '门槛', groupId: '组1', mode: 'count', value: 1 }, { id: '全部', groupId: '空组', mode: 'all' },
      ],
    }],
    conflictBackups: ['{"legacy":"保留"}'],
    replanHistory: [{ id: '过去', createdAt: now, label: '旧计划', mode: 'repair', moveCount: 0, snapshot: '{"legacy":true}' }],
    planVersions: [{
      id: '版本1', timestamp: now, reason: '测试', eventType: 'restore', affectedGoalIds: [], affectedGroupIds: [],
      affectedAssignmentIds: [], affectedDates: [], summary: { goalCount: 1, groupCount: 3, assignmentCount: 3,
        completedCount: 0, scheduledMinutes: 7000, movedTaskCount: 0, affectedDateCount: 1 },
      beforeState: '{"old":true}', afterState: '{"old":false}', schemaVersion: base.schemaVersion, localOnly: true,
    }],
  }
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), 'study-planner-table-test-'))
  root = join(parent, '数据')
  store = createTableStore(root)
})
afterEach(() => { rmSync(parent, { recursive: true }) })

describe('local CSV store', () => {
  it('backs up the exact full state before migration, preserving metadata and non-ledger minute differences', () => {
    expect(store.read()).toEqual({ missing: true })
    const s = fixture()
    const { state, revision } = store.initialize(s)
    expect(JSON.parse(readFileSync(join(root, '历史备份', revision, '迁移前原始数据.json'), 'utf8'))).toEqual(s)
    expect(state).toEqual(s)
    expect(text('任务').startsWith('\uFEFF')).toBe(true)
    expect(rowsOf(text('任务组'), '任务组')[1].归档).toBe('否')
    expect(rowsOf(text('任务'), '任务')[2].任务组ID).toBe('')
    const reopened = createTableStore(root)
    expect(reopened.read().state).toEqual(s)
    expect(reopened.read(revision)).toEqual({ revision })
    expect(store.history()).toMatchObject([{ reason: '迁移前', taskCount: 3 }])
  })

  it('keeps past events, the stable ID and date-free items; same-day prerequisites and very long tasks are valid', () => {
    const first = store.initialize(fixture())
    writeFileSync(csv('任务'), text('任务').replace('新独立项', '改名').replace('"35","1"', '"100","1"')
      + '新任务,新课,自学,,成果,,9999,任务3,0,8,,否,2026-12-01\n')
    writeFileSync(csv('学习记录'), text('学习记录').replace('"7","timer"', '"17","timer"'))
    expect(() => store.write(first.revision, first.state)).toThrowError(expect.objectContaining({ status: 409 }))
    const second = store.read(first.revision)
    expect(second.state.assignments[0]).toMatchObject({ actualMinutes: 20, progress: 100, status: 'done' })
    expect(second.state.assignments[0].statusHistory).toHaveLength(2)
    expect(second.state.assignments[2]).toMatchObject({ title: '改名', id: '任务3', scheduledDate: '2026-12-09' })
    expect(second.state.assignments[3]).toMatchObject({ standalone: true, groupId: '', scheduledDate: undefined, estimatedMinutes: 9999 })
    expect(second.state.goals[0].linkedAssignmentIds).toEqual(['任务3', '任务1', '新任务'])
    expect(second.state.taskGroups).toHaveLength(3)
    expect(createTableStore(root).read()).toEqual(second)
    second.state.assignments[3].scheduledDate = '2026-12-09'
    second.state.timer = { assignmentId: '新任务', running: true, startedAt: Date.now(), accumulatedSeconds: 42 }
    const third = store.write(second.revision, second.state)
    expect(store.read().state.timer).toEqual(second.state.timer)
    expect(rowsOf(text('任务'), '任务')[3].计划日期).toBe('2026-12-09')
    expect(() => store.restore(second.revision, first.revision)).toThrowError(expect.objectContaining({ status: 409 }))
    expect(store.restore(third.revision, second.revision).state).toEqual(createTableStore(root).read().state)
  })

  it('refuses missing/corrupt tables; an explicit restore keeps the damaged originals', () => {
    const first = store.initialize(fixture())
    unlinkSync(csv('科目'))
    expect(() => store.read()).toThrowError(/科目.csv/)
    expect(() => store.initialize(first.state)).toThrowError(expect.objectContaining({ status: 409 }))
    writeFileSync(csv('任务'), '任务ID,坏文件')
    let revision: string | undefined
    try { store.read() } catch (error) { revision = (error as { revision: string }).revision }
    expect(revision).toBeTruthy()
    expect(() => store.write(revision, first.state)).toThrowError(expect.objectContaining({ status: 409 }))
    expect(() => store.restore(revision, '../unsafe')).toThrowError(/备份编号/)
    const restored = store.restore(revision, first.revision)
    expect(restored.state).toEqual(first.state)
    expect(readFileSync(join(root, '历史备份', restored.revision, '恢复前原件', '任务.csv'), 'utf8')).toBe('任务ID,坏文件')
  })

  it('does not bootstrap from a demo, a subset or an existing empty folder', () => {
    expect(() => store.initialize({ ...fixture(), templateKind: 'demo' })).toThrowError(/演示/)
    expect(() => store.initialize({ ...fixture(), planVersions: undefined })).toThrowError(/完整/)
    expect(existsSync(root)).toBe(false)
    mkdirSync(root)
    expect(() => store.read()).toThrowError(/目录为空/)
    expect(() => store.initialize(fixture())).toThrowError(expect.objectContaining({ status: 409 }))
  })

  it('blocks truncation, duplicate IDs, invalid values, dangling references and circular prerequisites', () => {
    const first = store.initialize(fixture())
    const original = text('任务')
    const broken = [
      original.split('\r\n')[0],
      original + original.trim().split('\r\n').at(-1),
      original.replace('2026-12-09', '2026-02-30'),
      original.replace('"35","1"', '"101","1"'),
      original.replace('"任务3","新独立项","自学",""', '"任务3","新独立项","自学","无此组"'),
      original.replace('"成果"', '"错误目标"'),
      original.replace('"7000","","35"', '"7000","任务3","35"'),
      original + '"',
    ]
    for (const contents of broken) {
      writeFileSync(csv('任务'), contents)
      expect(() => store.read(first.revision)).toThrowError(expect.objectContaining({ status: 422 }))
      expect(text('任务')).toBe(contents)
    }
    expect(store.history()).toHaveLength(1)
    const s = fixture()
    s.assignments[1].prerequisiteTaskIds = ['任务1']
    s.taskGroups[0].prerequisiteGroupIds = ['旧组']
    expect(() => store.write(first.revision, s)).toThrowError(expect.objectContaining({ status: 409 }))
    expect(() => encode(s)).toThrowError(/循环/)
    expect(parseRows('\uFEFF"名字"\t"多行\n内容"\r\n', '\t')).toEqual([['名字', '多行\n内容']])
    expect(() => decode({ ...encode(fixture()), '学习记录.csv': '坏表' })).toThrowError(/列名/)
  })

  it('rolls back an interrupted installation before exposing the next read', () => {
    const first = store.initialize(fixture())
    symlinkSync(String(process.pid), join(root, '.写入锁'))
    expect(() => store.read(first.revision)).toThrowError(expect.objectContaining({ status: 409 }))
    unlinkSync(join(root, '.写入锁'))
    const transaction = join(root, '.正在提交')
    mkdirSync(transaction)
    mkdirSync(join(transaction, '旧'))
    writeFileSync(join(transaction, '事务.json'), JSON.stringify({ installed: { '任务.csv': '尚未落盘' } }))
    renameSync(csv('任务'), join(transaction, '旧', '任务.csv'))
    expect(createTableStore(root).read()).toEqual(first)
    expect(existsSync(transaction)).toBe(false)
  })
})
