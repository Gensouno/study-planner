import type { AppState, Assignment, CreateResult, Goal, IntakeTaskGroupDraft, PlanChangeEvent, TaskGroup, TaskGroupDraft } from '../types'
import { dependencyCycleLabels } from './dependencies'
import { updateGoalAndGroupLifecycle } from './goals'
import { uid } from './id'
import { isIntakeGroup, splitSessionCount } from './intake'
import { createAssignmentsForGroup } from './seed'
import { cloneActiveState } from './state'

export function taskGroupFromDraft(draft: TaskGroupDraft, state: AppState, now: string): TaskGroup {
  const recurring = Boolean(draft.recurring)
  const recurrenceStart = recurring ? (draft.recurrenceStart ?? state.settings.startDate) : undefined
  const recurrenceEnd = recurring ? (draft.recurrenceEnd ?? state.settings.endDate) : undefined
  return {
    id: uid('group'), subject: draft.subject, title: draft.title.trim() || '未命名任务组', priority: draft.priority,
    quantity: splitSessionCount(draft), sourceQuantity: Math.max(1, Math.round(draft.quantity)), unitMinutes: Math.max(1, Math.round(draft.unitMinutes)),
    targetDate: state.settings.endDate, dueDate: state.settings.endDate, dailyMax: draft.dailyMax,
    recurring, recurrenceStart, recurrenceEnd,
    recurrenceWeekdays: recurring ? Array.from(new Set(draft.recurrenceWeekdays ?? [])).sort() : undefined,
    countInStats: draft.countInStats, activityType: recurring ? 'recurring' : draft.activityType,
    highIntensity: draft.highIntensity, allowSplit: !recurring && Boolean(draft.allowSplit),
    splitSessionMinutes: !recurring && draft.allowSplit ? draft.splitSessionMinutes : undefined,
    prerequisiteGroupIds: !recurring ? Array.from(new Set(draft.prerequisiteGroupIds ?? [])) : [],
    notes: draft.notes, status: 'active', createdAt: now, updatedAt: now,
  }
}

function taskGroupFromIntakeDraft(draft: IntakeTaskGroupDraft, state: AppState, now: string): TaskGroup {
  const group = taskGroupFromDraft(draft, state, now)
  if (draft.kind !== 'single') return group
  return {
    ...group,
    quantity: 1,
    sourceQuantity: 1,
    dailyMax: undefined,
    recurring: false,
    recurrenceStart: undefined,
    recurrenceEnd: undefined,
    recurrenceWeekdays: undefined,
    hidden: true,
    hiddenStandalone: true,
    activityType: 'normal',
    highIntensity: false,
    allowSplit: false,
    splitSessionMinutes: undefined,
    prerequisiteGroupIds: [],
  }
}

const normalizedTitle = (title: string) => title.trim().toLowerCase()

function linkGoal(goal: Goal, group: TaskGroup, assignment: Assignment | undefined, now: string) {
  if (assignment) {
    goal.linkedAssignmentIds = Array.from(new Set([...goal.linkedAssignmentIds, assignment.id]))
  } else {
    goal.linkedTaskGroupIds = Array.from(new Set([...goal.linkedTaskGroupIds, group.id]))
    if (!goal.completionConditions.some(condition => condition.groupId === group.id)) {
      goal.completionConditions.push({ id: uid('condition'), groupId: group.id, mode: 'all' })
    }
  }
  goal.updatedAt = now
}

export function prepareBatch(before: AppState, batchId: string, itemIds?: string[], local = false): CreateResult {
  const next = cloneActiveState(before)
  const batch = next.intakeBatches.find(item => item.id === batchId)
  if (!batch) throw new Error('录入批次不存在，无法生成计划。')
  const selectedIds = itemIds?.length ? new Set(itemIds) : undefined
  const selected = batch.taskGroups.filter(item => !item.appliedAt && (!selectedIds || selectedIds.has(item.id)))
  if (!selected.length) throw new Error('这个录入批次中没有可安排的任务。')

  const originalEnd = next.settings.endDate
  for (const item of selected) {
    for (const date of [item.fixedDate, item.preferredDate, item.latestDate, item.desiredDate, item.recurrenceEnd]) {
      if (date && date > next.settings.endDate) next.settings.endDate = date
    }
  }

  const now = new Date().toISOString()
  const createdAssignmentIds: string[] = []
  const createdGroupIds: string[] = []
  const affectedGroupIds = new Set<string>()
  const affectedGoalIds = new Set<string>()
  const affectedDates = new Set<string>()
  const preparedGroups = new Map<string, TaskGroup>()
  const titles = new Map<string, TaskGroup[]>()
  const register = (group: TaskGroup) => {
    if (group.status === 'archived' || group.hiddenStandalone) return
    const key = normalizedTitle(group.title)
    titles.set(key, [...(titles.get(key) ?? []), group])
  }
  next.taskGroups.forEach(register)
  const pending = batch.taskGroups.filter(item => !item.appliedAt && selectedIds && !selectedIds.has(item.id))
  const unselectedGroups = new Set(pending.filter(isIntakeGroup).map(item => normalizedTitle(item.title)))
  const findGroup = (title: string, subject?: string) => {
    const key = normalizedTitle(title)
    const candidates = titles.get(key) ?? []
    const matches = subject && subject !== '其他' ? candidates.filter(group => group.subject === subject) : []
    if (matches.length === 1) return matches[0]
    if (candidates.length > 1) throw new Error(`有多个任务组叫“${title}”，请指定科目或改成不同的组名。`)
    if (candidates.length && subject && subject !== '其他' && candidates[0].subject !== '其他') {
      throw new Error(`任务组“${title}”属于${candidates[0].subject}，与${subject}不一致。请核对科目或组名。`)
    }
    if (candidates.length) return candidates[0]
    if (unselectedGroups.has(key)) throw new Error(`请同时勾选任务组“${title}”，再生成排期预览。`)
    return undefined
  }
  const addGroup = (group: TaskGroup) => {
    register(group)
    next.taskGroups.push(group)
    createdGroupIds.push(group.id)
    affectedGroupIds.add(group.id)
  }
  // Resolve definitions first, even when a task appears above its unit in the sheet.
  const tasks = selected.filter(item => item.kind === 'single')
  const memberSubjects = new Map<string, string>()
  for (const task of tasks) {
    if (task.parentGroupTitle && task.subject !== '其他') memberSubjects.set(normalizedTitle(task.parentGroupTitle), task.subject)
  }
  const definitions = selected.filter(isIntakeGroup)
  for (const item of definitions) {
    const subject = item.subject === '其他' ? memberSubjects.get(normalizedTitle(item.title)) ?? item.subject : item.subject
    const existing = item.emptyGroup && findGroup(item.title, subject)
    if (existing) {
      if (existing.recurring || item.prerequisiteGroupTitles?.length || item.prerequisiteGroupIds?.length) {
        throw new Error(`已有任务组“${item.title}”。请使用不同名称，或在原组上编辑规则。`)
      }
      preparedGroups.set(item.id, existing)
      continue
    }
    const group = taskGroupFromDraft({ ...item, subject }, next, now)
    if (local && !item.goalTitle) group.deadline = item.latestDate ?? item.desiredDate
    preparedGroups.set(item.id, group)
    addGroup(group)
  }
  for (const item of tasks) {
    const title = item.parentGroupTitle?.trim()
    if (!title) {
      // Local tasks never persist a placeholder group or participate in group lookups.
      const template = taskGroupFromIntakeDraft(item, next, now)
      if (!local) addGroup(template)
      preparedGroups.set(item.id, template)
      continue
    }
    let parent = findGroup(title, item.subject)
    if (!parent) {
      parent = taskGroupFromDraft({
        title, subject: memberSubjects.get(normalizedTitle(title)) ?? item.subject, priority: item.priority, unitMinutes: item.unitMinutes, quantity: 1,
        activityType: 'normal', highIntensity: false, countInStats: true, emptyGroup: true, goalIds: [],
      }, next, now)
      addGroup(parent)
    }
    if (parent.recurring) throw new Error(`重复任务组“${title}”不能接收组内任务。`)
    preparedGroups.set(item.id, parent)
  }
  for (const item of [...definitions, ...tasks]) {
    if (item.parentGroupTitle || !item.prerequisiteGroupTitles?.length) continue
    const group = preparedGroups.get(item.id)!
    const dependencies = item.prerequisiteGroupTitles.map(title => {
      const prerequisite = findGroup(title)
      if (!prerequisite) throw new Error(`找不到前置任务组“${title}”。请检查名称，或先录入该任务组。`)
      return prerequisite.id
    })
    group.prerequisiteGroupIds = Array.from(new Set([...(group.prerequisiteGroupIds ?? []), ...dependencies]))
  }
  const dependencyCycles = dependencyCycleLabels(next.taskGroups)
  if (dependencyCycles.length) throw new Error(`检测到循环依赖：${dependencyCycles[0]}。请先修改前置任务组。`)

  // Goal rows define outcomes only. A name on a task links just that task, not its siblings.
  const resolveGoal = (item: IntakeTaskGroupDraft, title: string) => {
    const key = normalizedTitle(title)
    const latestDate = item.latestDate ?? item.desiredDate ?? ''
    const candidates = next.goals.filter(goal => goal.status !== 'archived' && normalizedTitle(goal.title) === key)
    const matches = latestDate ? candidates.filter(goal => goal.latestDate === latestDate) : candidates
    if (matches.length > 1) throw new Error(`有多个目标叫“${title}”，请指定期限或修改名称。`)
    let goal = matches[0]
    if (!goal) {
      if (pending.some(row => row.kind === 'goal' && normalizedTitle(row.title) === key)) {
        throw new Error(`请同时勾选目标“${title}”，再生成排期预览。`)
      }
      if (candidates.length && local) throw new Error(`目标“${title}”已有其他期限，请核对名称和最晚完成日。`)
      goal = {
        id: uid('goal'), title, description: item.kind === 'goal' ? item.notes : undefined,
        priority: item.priority, desiredDate: item.desiredDate, latestDate, status: 'active',
        completionConditions: [], linkedTaskGroupIds: [], linkedAssignmentIds: [], createdAt: now, updatedAt: now,
      }
      next.goals.push(goal)
    }
    affectedGoalIds.add(goal.id)
    if (goal.latestDate) affectedDates.add(goal.latestDate)
    if (goal.desiredDate) affectedDates.add(goal.desiredDate)
    return goal
  }
  const namedGoals = new Map<string, Goal>()
  const goalRows = selected.filter(item => item.kind === 'goal')
  const references = selected.filter(item => item.kind !== 'goal' && item.goalTitle?.trim())
  // Prefer an explicit goal definition or a dated reference over a bare name.
  for (const item of [...goalRows, ...references].sort((a, b) =>
    Number(Boolean(b.latestDate || b.desiredDate)) - Number(Boolean(a.latestDate || a.desiredDate)))) {
    const goal = resolveGoal(item, item.kind === 'goal' ? item.title : item.goalTitle!.trim())
    namedGoals.set(item.id, goal)
    if (item.kind === 'goal') {
      item.appliedAt = now
      item.updatedAt = now
    }
  }

  const lastIndexByGroup = new Map<string, number>()
  for (const task of next.assignments) lastIndexByGroup.set(task.groupId, Math.max(task.index, lastIndexByGroup.get(task.groupId) ?? 0))
  for (const item of [...definitions, ...tasks]) {
    const group = preparedGroups.get(item.id)!
    const parent = Boolean(item.parentGroupTitle)
    const independent = local && group.hiddenStandalone
    const groupId = independent ? '' : group.id
    const template = parent ? { ...group, quantity: 1, sourceQuantity: 1, unitMinutes: item.unitMinutes, allowSplit: false, splitSessionMinutes: undefined } : group
    const assignments = (item.emptyGroup ? [] : createAssignmentsForGroup(template)).map(assignment => ({
      ...assignment,
      ...(independent ? { groupId, subject: group.subject, priority: group.priority, standalone: true, notes: item.notes,
        index: (lastIndexByGroup.get(groupId) ?? 0) + 1, prerequisiteTaskIds: [] } : {}),
      ...(local && item.kind === 'single' && !item.goalTitle ? { deadline: item.latestDate ?? item.desiredDate } : {}),
      ...(parent ? { title: item.title, subject: group.subject, titleCustomized: true, durationCustomized: item.unitMinutes !== group.unitMinutes, notes: item.notes, index: (lastIndexByGroup.get(group.id) ?? 0) + 1 } : {}),
      createdAt: now,
      updatedAt: now,
      createdBy: item.source === 'manual' ? 'user' as const : 'import' as const,
      scheduledDate: item.fixedDate ?? item.preferredDate ?? assignment.scheduledDate,
      locked: Boolean(item.fixedDate) || assignment.locked,
      intentStrength: item.fixedDate ? 'locked' as const : item.preferredDate ? 'manual' as const : assignment.intentStrength,
      scheduleSource: group.recurring ? 'recurring' as const : item.fixedDate || item.preferredDate ? 'import' as const : item.source === 'manual' ? 'system' as const : 'import' as const,
    }))
    next.assignments.push(...assignments)
    if (groupId) affectedGroupIds.add(groupId)
    for (const assignment of assignments) {
      lastIndexByGroup.set(groupId, Math.max(assignment.index, lastIndexByGroup.get(groupId) ?? 0))
      createdAssignmentIds.push(assignment.id)
      if (assignment.scheduledDate) affectedDates.add(assignment.scheduledDate)
    }
    const directAssignment = item.kind === 'single' ? assignments[0] : undefined
    for (const goal of next.goals) {
      if (!item.goalIds.includes(goal.id)) continue
      linkGoal(goal, group, directAssignment, now)
      affectedGoalIds.add(goal.id)
    }
    let goal = namedGoals.get(item.id)
    if (!goal && (item.latestDate || item.desiredDate) && !local) {
      goal = resolveGoal(item, `${item.title}完成目标`)
    }
    if (goal) linkGoal(goal, group, directAssignment, now)
    item.appliedAt = now
    item.appliedGroupId = groupId || undefined
    item.appliedAssignmentId = item.kind === 'single' ? assignments[0]?.id : undefined
    item.updatedAt = now
  }
  batch.status = batch.taskGroups.every(item => Boolean(item.appliedAt)) ? 'applied' : 'editing'
  batch.updatedAt = now
  const rangeDescription = next.settings.endDate > originalEnd ? `本方案将计划结束日从 ${originalEnd} 延长至 ${next.settings.endDate}。` : ''
  const event: PlanChangeEvent = {
    id: uid('event'), createdAt: now,
    type: 'new-task-insertion', action: 'insert', title: `安排录入批次：${batch.name}`,
    description: `本次统一加入 ${selected.length} 项录入内容，新增 ${createdAssignmentIds.length} 项任务、${createdGroupIds.length} 个任务组，涉及 ${affectedGoalIds.size} 个目标。${rangeDescription}`,
    affectedGoalIds: [...affectedGoalIds], affectedGroupIds: [...affectedGroupIds], affectedAssignmentIds: createdAssignmentIds,
    affectedDates: [...affectedDates].sort(),
    metadata: { intakeBatchId: batch.id, intakeItemIds: selected.map(item => item.id), preferredPreferences: ['preserve', 'balanced'] },
  }
  next.changeEvents = [...next.changeEvents, event].slice(-100)
  next.updatedAt = now
  return { state: updateGoalAndGroupLifecycle(next), event, createdAssignmentIds, createdGroupIds }
}
