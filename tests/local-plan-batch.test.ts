import { describe, expect, it } from 'vitest'
import { todayISO } from '../src/lib/date'
import { goalProgress, nearestRelevantLatestDate } from '../src/lib/goals'
import { parseLocalPlanBatch, prepareLocalPlanBatch, type LocalPlanBatch } from '../src/lib/local-plan-batch'
import { buildBlankState, normalizeState } from '../src/lib/seed'
import { validateStateInput } from '../src/lib/state-schema'
import { aggregateDaily, statisticsView } from '../src/lib/stats'
import type { AppState } from '../src/types'

function apply(input: Omit<LocalPlanBatch, 'revision'>, state: AppState = buildBlankState()) {
  const parsed = parseLocalPlanBatch({ ...input, revision: 'v1' })
  if (!parsed.success) throw new Error(parsed.error.message)
  return prepareLocalPlanBatch(state, parsed.data)
}

describe('local plans: task rows, not scheduler proposals', () => {
  it('keeps same-day prerequisites, unlimited minutes, dates outside the plan, and undated rows', () => {
    const day = todayISO()
    const { next, summary } = apply({
      days: [{ date: day, type: 'travel', availableMinutes: 0 }],
      constraints: [{ kind: 'unavailable', startDate: day }],
      groups: [
        { id: 'exercises', title: '习题', prerequisiteGroupIds: ['lectures'] },
        { id: 'lectures', title: '听课', deadline: '2020-01-01' },
        { id: 'empty', title: '复习' },
      ],
      tasks: [
        { id: 'solve', title: '选择题', groupId: 'exercises', prerequisiteTaskIds: ['watch'], scheduledDate: day, estimatedMinutes: 2000 },
        { id: 'watch', title: '网课', groupId: 'lectures', scheduledDate: day, estimatedMinutes: 120, locked: true },
        { id: 'read', title: '阅读', subject: '数据结构', deadline: '2040-01-01', priority: 5, index: 7 },
        { id: 'future', title: '综合题', scheduledDate: '2041-02-03' },
      ],
    })
    expect(summary).toMatchObject({ added: { groups: 3, tasks: 4 }, issues: [], exceptions: [] })
    expect(next.taskGroups.map(group => group.quantity)).toEqual([1, 1, 0])
    expect(next.assignments.map(item => item.scheduledDate)).toEqual([day, day, undefined, '2041-02-03'])
    expect(next.assignments[0].estimatedMinutes).toBe(2000)
    expect(next.assignments[2]).toMatchObject({ groupId: '', standalone: true, subject: '数据结构', index: 7, priority: 5 })
    expect(validateStateInput(next, 'indexeddb').success).toBe(true)
    const normalized = normalizeState(next)
    expect(normalized.goals).toEqual([])
    expect(normalized.taskGroups[1].deadline).toBe('2020-01-01')
    expect(normalized.assignments[0].prerequisiteTaskIds).toEqual(['watch'])
    expect(normalized.assignments[2]).toMatchObject({ id: 'read', groupId: '', subject: '数据结构', deadline: '2040-01-01', priority: 5 })
    const moved = apply({ tasks: [{ id: 'watch', scheduledDate: null }] }, next)
    expect(moved.next.assignments[1].scheduledDate).toBeUndefined()
    expect(moved.next.assignments[0].scheduledDate).toBe(day)
    expect(next.assignments[1].scheduledDate).toBe(day)
  })

  it('updates and renames by stable ID; no group is created for a standalone task', () => {
    const first = apply({
      goals: [{ id: 'pass', title: '完成' }],
      tasks: [{ id: 'a', title: '原名', goalIds: ['pass'], notes: '第一行\n"引用", 结束', index: undefined, estimatedMinutes: undefined }],
    }).next
    expect(first.assignments[0]).toMatchObject({ index: 1, estimatedMinutes: 30 })
    const second = apply({ tasks: [{ id: 'a', title: '新名称' }], goals: [{ id: 'pass', title: '达成目标' }] }, first).next
    expect(second.taskGroups).toHaveLength(0)
    expect(second.goals).toHaveLength(1)
    expect(second.assignments).toHaveLength(1)
    expect(second.assignments[0]).toMatchObject({ id: 'a', title: '新名称', notes: first.assignments[0].notes })
    expect(second.goals[0]).toMatchObject({ linkedAssignmentIds: ['a'], latestDate: '' })
    expect(goalProgress(second, second.goals[0])).toMatchObject({ latestRisk: false, latestMet: undefined, requiredCount: 1 })
    expect(nearestRelevantLatestDate(second, second.assignments[0])).toBeUndefined()
    expect(apply({ tasks: [{ id: 'a', title: '新名称' }] }, second).next).toBe(second)
    const detached = apply({ tasks: [{ id: 'a', goalIds: [] }] }, second).next
    expect(detached.goals[0].linkedAssignmentIds).toEqual([])
  })

  it('counts overlapping group and individual links once; preserves retained goal conditions', () => {
    const first = apply({
      groups: [{ id: 'g', title: '题目', goalIds: ['pass'] }, { id: 'empty', title: '空组' }],
      tasks: [
        { id: 'a', title: 'A', progress: 100, groupId: 'g', goalIds: ['pass'] },
        { id: 'b', title: 'B', groupId: 'g' },
        { id: 'c', title: 'C', goalIds: ['pass'] },
      ],
      goals: [{ id: 'pass', title: '目标' }],
    }).next
    const progress = goalProgress(first, first.goals[0])
    expect(progress).toMatchObject({ completedCount: 1, requiredCount: 3, progress: 1 / 3, countedAssignmentIds: ['a', 'b', 'c'] })
    expect(goalProgress(first, { ...first.goals[0], completionConditions: [] })).toEqual({
      ...progress, conditionDetails: [expect.objectContaining({ groupId: 'g', required: 2 })],
    })
    const partial = apply({ goals: [{ id: 'pass', completionConditions: [{ groupId: 'g', mode: 'percentage', value: 50 }] }] }, first).next
    const linked = apply({ goals: [{ id: 'pass', linkedTaskGroupIds: ['g', 'empty'] }] }, partial).next
    expect(linked.goals[0].completionConditions[0]).toEqual(partial.goals[0].completionConditions[0])
    expect(goalProgress(linked, linked.goals[0])).toMatchObject({ completedCount: 1, requiredCount: 2, progress: 0.5 })
    const detached = apply({ goals: [{ id: 'pass', linkedTaskGroupIds: ['empty'] }], tasks: [{ id: 'c', progress: 100 }] }, linked).next
    expect(detached.goals[0].completionConditions.map(item => item.groupId)).toEqual(['empty'])
    expect(detached.goals[0].status).toBe('completed')
    const reopened = apply({ tasks: [{ id: 'c', progress: 0 }] }, detached).next
    expect(reopened.goals[0].status).toBe('active')
    expect(reopened.assignments[2].statusHistory?.map(item => item.status)).toEqual(['done', 'todo'])
  })

  it('keeps execution evidence and archives while changing group membership', () => {
    const first = apply({
      groups: [{ id: 'g', title: '存档', archived: true, subject: '概率论' }, { id: 'g2', title: '普通组', subject: '408' }],
      tasks: [{ id: 'a', groupId: 'g', title: '旧记录' }, { id: 'b', title: '第二节', groupId: 'g2' }],
      goals: [{ id: 'old', title: '旧目标', linkedTaskGroupIds: ['g'], archived: true }],
    }).next
    first.assignments[0].actualMinutes = 42
    first.assignments[0].timeEntries.push({ id: 'r1', source: 'manual', minutes: 10, createdAt: first.updatedAt })
    const next = apply({ groups: [{ id: 'g2', title: '新组名' }], tasks: [{ id: 'b', groupId: '' }] }, first).next
    expect(next.assignments[0]).toEqual(first.assignments[0])
    expect(next.taskGroups[0]).toEqual(first.taskGroups[0])
    expect(next.goals[0]).toEqual(first.goals[0])
    expect(next.assignments[1]).toMatchObject({ title: '第二节', groupId: '', standalone: true, subject: '408' })
    expect(next.taskGroups[1].quantity).toBe(0)
    expect(next.planVersions).toHaveLength(2)
  })

  it('aggregates standalone tasks and real vs inferred minutes without persisting report buckets', () => {
    const day = todayISO()
    const state = apply({ tasks: [
      { id: 'a', title: '阅读', subject: '英语', scheduledDate: day, estimatedMinutes: 45, progress: 100 },
      { id: 'b', title: '背诵', subject: '英语', scheduledDate: day, estimatedMinutes: 30 },
      { id: 'c', title: '练习', subject: '数学', estimatedMinutes: 10 },
    ] }).next
    state.assignments[1].actualMinutes = 35
    state.assignments[1].timeEntries = [{ id: 'timer', minutes: 30, date: day, source: 'timer', createdAt: state.updatedAt }]
    state.assignments[2].actualMinutes = 10
    state.assignments[2].timeEntries = [{ id: 'manual', minutes: 10, date: day, source: 'manual', createdAt: state.updatedAt }]
    const view = statisticsView(state)
    expect(view.taskGroups.map(group => [group.subject, group.quantity])).toEqual([['英语', 2], ['数学', 1]])
    expect(state.taskGroups).toHaveLength(0)
    expect(state.assignments.every(item => !item.groupId)).toBe(true)
    for (const plan of [state, view]) {
      expect(aggregateDaily(plan.assignments, new Map(plan.taskGroups.map(group => [group.id, group])), false, day, day)[0])
        .toMatchObject({ planned: 75, plannedTasks: 2, doneTasks: 1, actual: 45, timerActual: 30, legacyActual: 5, manualActual: 10, inferred: 45 })
    }
  })

  it('preserves the nested newPlan contract in preview and apply, including empty groups and optional dates', () => {
    const newPlan = {
      name: '专题', subject: '数据结构', goal: { title: '学习' },
      groups: [{ title: '第一章', tasks: [{ title: '网课', estimatedMinutes: 5 }, { title: '习题', scheduledDate: todayISO() }] }, { title: '第二章' }],
      tasks: [{ title: '综合题' }],
    }
    const state = buildBlankState()
    const preview = apply({ newPlan, preview: true }, state)
    expect(state.assignments).toHaveLength(0)
    expect(preview.summary.added).toEqual({ tasks: 3, groups: 2 })
    expect(preview.next.planVersions).toHaveLength(0)
    const { next } = apply({ newPlan }, state)
    expect(next.assignments.map(item => [item.index, item.title, item.scheduledDate])).toEqual([
      [1, '网课', undefined], [2, '习题', todayISO()], [1, '综合题', undefined],
    ])
    expect(next.goals[0].linkedAssignmentIds).toEqual([next.assignments[2].id])
    expect(next.goals[0].linkedTaskGroupIds).toEqual(next.taskGroups.map(group => group.id))
    expect(() => apply({ newPlan }, next)).toThrow(/同名/)
  })

  it('keeps legacy standalone wrappers, unfinished form drafts, and zero-minute estimates', () => {
    const day = todayISO()
    const old = apply({
      groups: [{ id: 'g', title: '旧任务' }],
      goals: [{ id: 'finish', title: '完成旧任务', linkedTaskGroupIds: ['g'] }],
      tasks: [{ id: 't', title: '旧任务', estimatedMinutes: 0, groupId: 'g', scheduledDate: day }],
    }).next
    old.taskGroups[0].hidden = true
    old.taskGroups[0].hiddenStandalone = true
    old.intakeBatches.push({
      id: 'draft', name: '未提交', taskGroups: [], status: 'editing', source: 'manual',
      formDraft: { kind: 'single', parentGroupTitle: '第一节', prerequisiteGroupTitles: ['基础'] },
      createdAt: old.updatedAt, updatedAt: old.updatedAt,
    })
    const next = apply({ tasks: [{ id: 't', subject: '数学', progress: 100 }] }, old).next
    expect(next.taskGroups[0]).toMatchObject({ id: 'g', hidden: true, hiddenStandalone: true, subject: '数学' })
    expect(next.goals[0].status).toBe('completed')
    expect(next.assignments[0]).toMatchObject({ id: 't', groupId: 'g', estimatedMinutes: 0, timeEntries: [], subject: '数学' })
    expect(statisticsView(next).taskGroups[0].hidden).toBe(false)
    const validated = validateStateInput(next, 'indexeddb')
    expect(validated.success).toBe(true)
    expect(validated.data?.intakeBatches).toEqual(old.intakeBatches)
  })

  it('rejects malformed data, missing references, duplicate IDs and mixed cycles atomically', () => {
    const state = buildBlankState()
    expect(() => apply({ tasks: [{ id: 'a', title: 'A' }, { id: 'a', title: 'B' }] }, state)).toThrow(/重复/)
    expect(() => apply({ tasks: [{ title: 'A', progress: 101 }] }, state)).toThrow()
    expect(() => apply({ tasks: [{ title: 'A', scheduledDate: '2025-02-29' }] }, state)).toThrow()
    expect(() => apply({ tasks: [{ title: 'A', prerequisiteTaskIds: ['x'] }] }, state)).toThrow(/不存在/)
    expect(() => apply({ groups: [{ title: 'A', goalIds: ['x'] }] }, state)).toThrow(/不存在/)
    expect(() => apply({ groups: [{ id: 'g', title: 'A', prerequisiteGroupIds: ['g'] }] }, state)).toThrow(/循环/)
    expect(() => apply({ tasks: [{ id: 'x', title: 'A', prerequisiteTaskIds: ['x'] }] }, state)).toThrow(/循环/)
    expect(() => apply({
      groups: [{ id: 'g1', title: 'A' }, { id: 'g2', title: 'B', prerequisiteGroupIds: ['g1'] }],
      tasks: [{ id: 'a', title: '阅读', groupId: 'g1', prerequisiteTaskIds: ['b'] }, { id: 'b', title: '听课', groupId: 'g2' }],
    }, state)).toThrow(/循环/)
    expect(state.assignments).toHaveLength(0)
    expect(state.taskGroups).toHaveLength(0)
    expect(state.planVersions).toHaveLength(0)
  })
})
