import { z } from 'zod'
import type { AppState, Assignment, Goal, GoalCondition, PlanChangeEvent, TaskGroup } from '../types'
import { validateLocalDependencies } from './dependencies'
import { addInferredCompletionEntry, appendStatusEvent } from './execution'
import { timestampForDate, todayISO } from './date'
import { updateGoalAndGroupLifecycle } from './goals'
import { uid } from './id'
import { cloneActiveState } from './state'
import { createPlanVersion } from './versions'

const text = z.string().trim().min(1)
const id = z.string().min(1).regex(/^[^,，;；|\s]+$/, '编号不能含分隔符或空白')
const notes = z.string().optional()
const date = z.iso.date()
const optionalDate = date.nullable().optional()
const minutes = z.number().int().nonnegative()
const priority = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(5)])
const ids = z.array(id)
const goalCondition = z.strictObject({
  id: id.optional(), groupId: id, mode: z.enum(['all', 'percentage', 'count']), value: z.number().int().positive().optional(),
})
const base = { id: id.optional(), title: text.optional(), priority: priority.optional() }
const member = { ...base, subject: text.optional(), notes, goalIds: ids.optional(), deadline: optionalDate }
const taskSchema = z.strictObject({
  ...member, groupId: z.union([id, z.literal('')]).nullable().optional(), scheduledDate: optionalDate,
  estimatedMinutes: minutes.optional(), index: z.number().int().positive().optional(), locked: z.boolean().optional(),
  progress: z.number().int().min(0).max(100).optional(), prerequisiteTaskIds: ids.optional(),
})
const groupSchema = z.strictObject({
  ...member, prerequisiteGroupIds: ids.optional(), archived: z.boolean().optional(),
})
const goalSchema = z.strictObject({
  ...base, description: notes, desiredDate: optionalDate, latestDate: optionalDate, archived: z.boolean().optional(),
  linkedTaskGroupIds: ids.optional(), linkedAssignmentIds: ids.optional(), completionConditions: z.array(goalCondition).optional(),
})
const batchSchema = z.strictObject({
  revision: z.string().min(1), preview: z.boolean().optional(),
  tasks: z.array(taskSchema).optional(), groups: z.array(groupSchema).optional(), goals: z.array(goalSchema).optional(),
  newPlan: z.strictObject({
    name: text, subject: text, goal: goalSchema.optional(),
    groups: z.array(groupSchema.extend({ tasks: z.array(taskSchema).optional() })).optional(),
    tasks: z.array(taskSchema).optional(),
  }).optional(),
  // Accept legacy metadata without using it to place or split any task.
  allowTodayIncoming: z.strictObject({ date, taskIds: ids }).optional(),
  days: z.array(z.strictObject({
    date, type: z.enum(['regular', 'study', 'travel', 'custom']).optional(), availableMinutes: minutes.nullable().optional(), note: notes,
  })).optional(),
  constraints: z.array(z.strictObject({
    id: id.optional(), startDate: date.optional(), endDate: date.optional(),
    kind: z.enum(['unavailable', 'reduced-capacity', 'special-capacity', 'protected-buffer', 'note']).optional(),
    capacityMinutes: minutes.nullable().optional(), protected: z.boolean().optional(), reason: notes,
  })).optional(),
  settings: z.strictObject({
    planName: text.optional(), regularMinutes: minutes.optional(), studyMinutes: minutes.optional(), travelMinutes: minutes.optional(),
    customSubjects: z.array(text).optional(),
  }).optional(),
})

export const parseLocalPlanBatch = (input: unknown) => batchSchema.safeParse(input)
export type LocalPlanBatch = z.infer<typeof batchSchema>
type GoalPatch = z.infer<typeof goalSchema>

const unique = (values: string[]) => [...new Set(values)]
function checkUnique(values: string[], label: string) {
  const seen = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) throw new Error(`${label}包含重复编号：${value}`)
    seen.add(value)
  }
}

function requireItem<T>(items: Map<string, T>, key: string, label: string): T {
  const item = items.get(key)
  if (!item) throw new Error(`${label}不存在：${key}`)
  return item
}

// Blank optional cells arrive as explicit undefined in browser imports. They
// must leave an existing value (or the default for a new row) intact.
function patchDefined(item: object, fields: object) {
  Object.assign(item, Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)))
}

function identify<T extends { id?: string }>(rows: T[], prefix: string, label: string) {
  const items = rows.map(row => ({ ...row, id: row.id ?? uid(prefix) }))
  checkUnique(items.map(item => item.id), label)
  return items
}

/** Translate the old nested import into the same explicit rows used by the editor. */
function expandBatch(state: AppState, batch: LocalPlanBatch) {
  const tasks = [...(batch.tasks ?? [])]
  const groups = [...(batch.groups ?? [])]
  const goals = [...(batch.goals ?? [])]
  const input = batch.newPlan
  if (input) {
    const names = new Set(state.taskGroups.map(group => group.title.trim().toLowerCase()))
    const linkedTaskGroupIds: string[] = []
    const linkedAssignmentIds: string[] = []
    for (const { tasks: children, ...group } of input.groups ?? []) {
      const name = group.title?.toLowerCase()
      if (!group.id && name && names.has(name)) throw new Error(`已存在同名任务组“${group.title}”，请指定编号。`)
      if (name) names.add(name)
      const groupId = group.id ?? uid('group')
      linkedTaskGroupIds.push(groupId)
      groups.push({ ...group, subject: group.subject ?? input.subject, id: groupId })
      for (const task of children ?? []) tasks.push({ ...task, groupId })
    }
    for (const task of input.tasks ?? []) {
      const taskId = task.id ?? uid('task')
      linkedAssignmentIds.push(taskId)
      tasks.push({ ...task, subject: task.subject ?? input.subject, id: taskId })
    }
    if (input.goal) {
      const previous = state.goals.find(goal => goal.id === input.goal?.id)
      if (!input.goal.id && state.goals.some(goal => goal.title.trim().toLowerCase() === input.goal?.title?.toLowerCase())) {
        throw new Error('已存在同名目标，请指定编号。')
      }
      goals.push({
        ...input.goal,
        linkedTaskGroupIds: [...(input.goal.linkedTaskGroupIds ?? previous?.linkedTaskGroupIds ?? []), ...linkedTaskGroupIds],
        linkedAssignmentIds: [...(input.goal.linkedAssignmentIds ?? previous?.linkedAssignmentIds ?? []), ...linkedAssignmentIds],
      })
    }
  }
  return { tasks: identify(tasks, 'task', '任务'), groups: identify(groups, 'group', '任务组'), goals: identify(goals, 'goal', '目标') }
}

function updateGoalLinks(goal: Goal, patch: GoalPatch) {
  if (patch.linkedAssignmentIds) goal.linkedAssignmentIds = unique(patch.linkedAssignmentIds)
  if (!patch.linkedTaskGroupIds && !patch.completionConditions) return
  const conditions = patch.completionConditions ?? goal.completionConditions
  checkUnique(conditions.map(item => item.groupId), '目标完成条件')
  const byGroup = new Map(conditions.map(item => [item.groupId, item]))
  goal.linkedTaskGroupIds = unique([
    ...(patch.linkedTaskGroupIds ?? goal.linkedTaskGroupIds),
    ...(patch.completionConditions ?? []).map(item => item.groupId),
  ])
  goal.completionConditions = goal.linkedTaskGroupIds.map((groupId): GoalCondition => {
    const condition = byGroup.get(groupId)
    const mode = condition?.mode ?? 'all'
    const value = condition?.value
    if (mode !== 'all' && (!value || (mode === 'percentage' && value > 100))) throw new Error(`目标“${goal.title}”的完成条件数值无效。`)
    const prior = goal.completionConditions.find(item => item.groupId === groupId && item.mode === mode)
    return { id: condition?.id ?? prior?.id ?? uid('condition'), groupId, mode, value }
  })
}

function updateProgress(item: Assignment, progress: number, now: string) {
  const today = todayISO()
  item.progress = progress
  item.status = progress === 100 ? 'done' : progress === 0 ? 'todo' : 'partial'
  item.completedAt = progress === 100 ? timestampForDate(today) : undefined
  appendStatusEvent(item, item.status, progress, today,
    item.status === 'done' ? 'completion' : item.status === 'partial' ? 'partial' : 'reopen', now)
  if (item.status === 'done' && item.actualMinutes <= 0) addInferredCompletionEntry(item, today, now)
  item.remainingMinutes = progress === 100 ? 0 : Math.max(0, item.estimatedMinutes - item.actualMinutes)
}

function updateMetadata(next: AppState, batch: LocalPlanBatch, event: PlanChangeEvent) {
  if (batch.settings) {
    patchDefined(next.settings, batch.settings)
    if (batch.settings.customSubjects) next.settings.customSubjects = unique(batch.settings.customSubjects)
  }
  checkUnique(batch.days?.map(item => item.date) ?? [], '日期')
  for (const { date: day, availableMinutes, ...fields } of batch.days ?? []) {
    const config = next.dayConfigs[day] ?? { date: day, type: 'regular' }
    patchDefined(config, fields)
    if (availableMinutes !== undefined) config.availableMinutes = availableMinutes ?? undefined
    config.userSet = true
    next.dayConfigs[day] = config
    event.affectedDates.push(day)
  }
  const constraints = new Map(next.calendarConstraints.map(item => [item.id, item]))
  checkUnique(batch.constraints?.flatMap(item => item.id ? [item.id] : []) ?? [], '日期约束')
  for (const { id: constraintId, capacityMinutes, ...fields } of batch.constraints ?? []) {
    const previous = constraintId ? requireItem(constraints, constraintId, '日期约束') : undefined
    const startDate = fields.startDate ?? previous?.startDate
    const endDate = fields.endDate ?? previous?.endDate ?? startDate
    const kind = fields.kind ?? previous?.kind
    if (!startDate || !endDate || endDate < startDate || !kind) throw new Error('日期约束需要有效的日期范围和类型。')
    const item = previous ?? { id: uid('constraint'), startDate, endDate, kind, protected: false, createdAt: event.createdAt, updatedAt: event.createdAt }
    patchDefined(item, fields)
    if (capacityMinutes !== undefined) item.capacityMinutes = capacityMinutes ?? undefined
    if (!previous) next.calendarConstraints.push(item)
    event.affectedDates.push(startDate, endDate)
  }
}

/** Validate the complete graph after upserts, allowing forward references in a batch. */
export function prepareLocalPlanBatch(baseline: AppState, batch: LocalPlanBatch) {
  const rows = expandBatch(baseline, batch)
  let next = cloneActiveState(baseline)
  const now = new Date().toISOString()
  const tasks = new Map(next.assignments.map(item => [item.id, item]))
  const groups = new Map(next.taskGroups.map(item => [item.id, item]))
  const goals = new Map(next.goals.map(item => [item.id, item]))
  const event: PlanChangeEvent = {
    id: uid('event'), type: 'rule-change', action: 'repair', title: batch.newPlan?.name ?? '本地接口批量修改',
    description: '按任务行更新学习计划。', createdAt: now,
    affectedGoalIds: [], affectedGroupIds: [], affectedAssignmentIds: [], affectedDates: [],
  }
  const moves: Array<{ assignmentId: string; fromDate?: string; toDate?: string }> = []
  const changes: Array<{ entityType: string; entityId: string; title: string; changeType: string }> = []
  const timestamps = new Set<{ updatedAt?: string }>()
  function record(entityType: 'assignment' | 'task-group' | 'goal', item: Assignment | TaskGroup | Goal, added: boolean) {
    if (timestamps.has(item)) return
    timestamps.add(item)
    changes.push({ entityType, entityId: item.id, title: item.title, changeType: added ? 'added' : 'updated' })
    if (entityType === 'assignment') event.affectedAssignmentIds.push(item.id)
    else if (entityType === 'task-group') event.affectedGroupIds.push(item.id)
    else event.affectedGoalIds.push(item.id)
  }

  updateMetadata(next, batch, event)
  for (const { id, deadline, archived, prerequisiteGroupIds, goalIds: _, ...fields } of rows.groups) {
    const prior = groups.get(id)
    const title = fields.title ?? prior?.title
    if (!title) throw new Error(`新增任务组需要标题：${id}`)
    const group: TaskGroup = prior ?? {
      id, title, subject: '其他', priority: 3, quantity: 0, unitMinutes: 30,
      targetDate: '', dueDate: '', countInStats: true, status: 'active', createdAt: now,
    }
    const before = JSON.stringify(prior)
    patchDefined(group, fields)
    if (deadline !== undefined) group.deadline = deadline ?? undefined
    if (prerequisiteGroupIds) group.prerequisiteGroupIds = unique(prerequisiteGroupIds)
    if (archived !== undefined) {
      group.hidden = archived || Boolean(group.hiddenStandalone)
      if (archived) group.status = 'archived'
      else if (group.status === 'archived') group.status = 'active'
    }
    if (!prior) { groups.set(id, group); next.taskGroups.push(group) }
    if (before !== JSON.stringify(group)) record('task-group', group, !prior)
  }
  const changedSubjects = new Set(rows.groups.filter(group => group.subject !== undefined).map(group => group.id))
  const lastIndex = new Map<string, number>()
  for (const item of tasks.values()) {
    lastIndex.set(item.groupId, Math.max(lastIndex.get(item.groupId) ?? 0, item.index))
    const group = groups.get(item.groupId)
    if (group && changedSubjects.has(group.id)) item.subject = group.subject
  }
  for (const { id, groupId, scheduledDate, deadline, progress, prerequisiteTaskIds, goalIds: _, ...fields } of rows.tasks) {
    const prior = tasks.get(id)
    const title = fields.title ?? prior?.title
    if (!title) throw new Error(`新增任务需要标题：${id}`)
    const parent = groupId === undefined ? prior?.groupId ?? '' : groupId ?? ''
    const group = parent ? requireItem(groups, parent, '任务组') : undefined
    const item: Assignment = prior ?? {
      id, title, groupId: parent, index: (lastIndex.get(parent) ?? 0) + 1, estimatedMinutes: 30, actualMinutes: 0,
      progress: 0, status: 'todo', locked: false, timeEntries: [], scheduleSource: 'manual', intentStrength: 'manual',
      createdAt: now, createdBy: 'user', titleCustomized: true,
    }
    const before = JSON.stringify(prior)
    if (fields.title && fields.title !== item.title) item.titleCustomized = true
    if (fields.estimatedMinutes !== undefined && fields.estimatedMinutes !== item.estimatedMinutes) {
      item.manuallyEstimated = true
      item.durationCustomized = true
      if (item.status !== 'done') item.remainingMinutes = Math.max(0, fields.estimatedMinutes - item.actualMinutes)
    }
    const previousGroup = groups.get(item.groupId)
    if (fields.locked !== undefined && fields.locked !== item.locked) item.intentStrength = fields.locked ? 'locked' : 'manual'
    // A legacy one-task wrapper still owns the subject column. Keep its ID
    // and goal links when editing the subject of the visible standalone task.
    if (group?.hiddenStandalone && fields.subject && fields.subject !== group.subject) {
      group.subject = fields.subject
      record('task-group', group, false)
    }
    patchDefined(item, fields)
    item.groupId = parent
    item.standalone = !parent || Boolean(group?.hiddenStandalone)
    item.subject = group?.subject ?? fields.subject ?? item.subject ?? previousGroup?.subject ?? '其他'
    if (prerequisiteTaskIds) item.prerequisiteTaskIds = unique(prerequisiteTaskIds)
    if (deadline !== undefined) item.deadline = deadline ?? undefined
    if (scheduledDate !== undefined && (scheduledDate ?? undefined) !== item.scheduledDate) {
      event.type = 'bulk-move'
      if (item.scheduledDate) event.affectedDates.push(item.scheduledDate)
      if (scheduledDate) event.affectedDates.push(scheduledDate)
      moves.push({ assignmentId: id, fromDate: item.scheduledDate, toDate: scheduledDate ?? undefined })
      item.previousDate = item.scheduledDate
      item.scheduledDate = scheduledDate ?? undefined
      item.lastManualMoveAt = now
      item.scheduleSource = 'manual'
      item.intentStrength = item.locked ? 'locked' : 'manual'
    }
    if (progress !== undefined && progress !== item.progress) {
      if (next.timer.assignmentId === id) throw new Error(`请先结束任务计时：${item.title}`)
      updateProgress(item, progress, now)
    }
    lastIndex.set(parent, Math.max(lastIndex.get(parent) ?? 0, item.index))
    if (!prior) { tasks.set(id, item); next.assignments.push(item) }
    if (before !== JSON.stringify(item)) {
      record('assignment', item, !prior)
      if (previousGroup) event.affectedGroupIds.push(previousGroup.id)
      if (parent) event.affectedGroupIds.push(parent)
    }
  }
  validateLocalDependencies(next.taskGroups, next.assignments)

  for (const patch of rows.goals) {
    const { id, title, description, priority, archived, desiredDate, latestDate } = patch
    const prior = goals.get(id)
    const goalTitle = title ?? prior?.title
    if (!goalTitle) throw new Error(`新增目标需要标题：${id}`)
    const goal: Goal = prior ?? {
      id, title: goalTitle, latestDate: '', priority: 3, status: 'active', completionConditions: [],
      linkedTaskGroupIds: [], linkedAssignmentIds: [], createdAt: now, updatedAt: now,
    }
    const before = JSON.stringify(prior)
    if (title) goal.title = title
    if (description !== undefined) goal.description = description
    if (priority !== undefined) goal.priority = priority
    if (archived) goal.status = 'archived'
    else if (archived === false && goal.status === 'archived') goal.status = 'active'
    if (desiredDate !== undefined) goal.desiredDate = desiredDate ?? undefined
    if (latestDate !== undefined) goal.latestDate = latestDate ?? ''
    if (goal.desiredDate && goal.latestDate && goal.desiredDate > goal.latestDate) throw new Error(`目标“${goal.title}”的期望日期晚于截止日期。`)
    updateGoalLinks(goal, patch)
    goal.linkedTaskGroupIds.forEach(key => requireItem(groups, key, '目标对应任务组'))
    goal.linkedAssignmentIds.forEach(key => requireItem(tasks, key, '目标对应任务'))
    if (!prior) { goals.set(id, goal); next.goals.push(goal) }
    if (before !== JSON.stringify(goal)) record('goal', goal, !prior)
  }

  const goalPatches = new Map(rows.goals.map(item => [item.id, item]))
  function linkMembers(members: Array<{ id: string; goalIds?: string[] }>, key: 'linkedTaskGroupIds' | 'linkedAssignmentIds') {
    for (const { id, goalIds } of members) {
      if (!goalIds) continue
      goalIds.forEach(goalId => requireItem(goals, goalId, '目标'))
      for (const goal of goals.values()) {
        const ids = goal[key]
        const linked = goalIds.includes(goal.id)
        if (ids.includes(id) === linked) continue
        if (goalPatches.get(goal.id)?.[key]) throw new Error(`“${goal.title}”与 ${id} 的关联定义不一致。`)
        updateGoalLinks(goal, { [key]: linked ? [...ids, id] : ids.filter(value => value !== id) })
        record('goal', goal, false)
      }
    }
  }
  linkMembers(rows.groups, 'linkedTaskGroupIds')
  linkMembers(rows.tasks, 'linkedAssignmentIds')

  const metadataChanged = (['settings', 'dayConfigs', 'calendarConstraints'] as const)
    .some(field => JSON.stringify(next[field]) !== JSON.stringify(baseline[field]))
  const changed = Boolean(changes.length || metadataChanged)
  const added = { tasks: next.assignments.length - baseline.assignments.length, groups: next.taskGroups.length - baseline.taskGroups.length }
  event.affectedGroupIds = unique(event.affectedGroupIds)
  event.affectedDates = unique(event.affectedDates).sort()
  const summary = {
    changed, moves, changes, dates: event.affectedDates, goalIds: event.affectedGoalIds, issues: [], exceptions: [],
    ...(added.tasks || added.groups ? { added } : {}),
  }
  if (!changed) return { next: baseline, summary }
  timestamps.forEach(item => { item.updatedAt = now })
  next = updateGoalAndGroupLifecycle(next)
  if (!batch.preview) {
    if (added.tasks || added.groups) { event.type = 'new-task-insertion'; event.action = 'insert' }
    next.dataRevision = (baseline.dataRevision ?? 1) + 1
    next.updatedAt = now
    next.guestModified = true
    next.changeEvents = [...baseline.changeEvents, event].slice(-100)
    next.planVersions = [...baseline.planVersions, createPlanVersion(baseline, next, event, event.title)].slice(-10)
  }
  return { next, summary }
}
