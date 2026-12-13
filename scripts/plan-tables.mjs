// The CSV files own their columns. The companion file contains non-tabular
// state, including the history and the audit data needed to interpret edits.
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { appStateIngressSchema } from '../src/lib/state-schema.ts'
import { validateLocalDependencies } from '../src/lib/dependencies.ts'
import { updateGoalAndGroupLifecycle } from '../src/lib/goals.ts'
import { columns, parseRows } from './plan-tables-csv.mjs'
import { diskStore } from './plan-tables-store.mjs'

export { columns }
const names = [...Object.keys(columns).map(k => k + '.csv'), '设置.json']
const check = (ok, msg) => { if (!ok) throw new Error(msg) }
const escape = value => '"' + String(value ?? '').replaceAll('"', '""') + '"'
const stringify = rows => '\uFEFF' + rows.map(row => row.map(escape).join(',')).join('\r\n') + '\r\n'
const unique = items => [...new Set(items)]
const separator = /[,，;；|\s]+/
const ids = value => unique(value.split(separator).filter(Boolean))
const dateSchema = z.iso.date()
const bool = value => value ? '是' : '否'
const preserved = new Set(['备注', '说明', '任务名称', '任务组名称', '目标名称'])

function required(value, field) {
  check(value?.trim(), field + ' 不能为空')
  return value
}

function iso(value) {
  if (!value) return undefined
  check(dateSchema.safeParse(value).success, '无效日期 ' + value + '，请用 YYYY-MM-DD')
  return value
}

function integer(text, field, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (text === '' && fallback !== undefined) return fallback
  const value = Number(text)
  check(/^\d+$/.test(text) && value >= min && value <= max, field + ' 数值无效：' + text)
  return value
}

function priority(text) {
  const value = integer(text, '优先级', 3)
  check([0, 1, 2, 3, 5].includes(value), '优先级应为 0、1、2、3 或 5')
  return value
}

function flag(value) {
  check(['是', '否', '1', '0', 'true', 'false', ''].includes(value), '请填写是或否')
  return ['是', '1', 'true'].includes(value)
}

export function rowsOf(text, name) {
  const rows = parseRows(text, ',', name)
  const header = rows.shift()?.map(c => c.trim())
  check(header && header.length === columns[name].length && columns[name].every(k => header.includes(k)),
    name + '.csv 列名不匹配，请保留表头')
  const seen = new Set()
  return rows.map((row, i) => {
    check(row.length === header.length, name + ' 第 ' + (i + 2) + ' 行列数不符')
    const obj = Object.fromEntries(header.map((key, j) => [key, preserved.has(key) ? row[j] : row[j].trim()]))
    const id = required(obj[columns[name][0]], name + ' 第 ' + (i + 2) + ' 行编号')
    check(!seen.has(id), name + ' 重复编号 ' + id)
    if (name !== '科目') check(!separator.test(id), name + ' 编号不能含分隔符 ' + id)
    seen.add(id)
    return obj
  })
}

function validateState(s) {
  const validation = appStateIngressSchema.safeParse(s)
  if (!validation.success) {
    const issue = validation.error.issues[0]
    throw new Error('计划格式有误：' + issue.path.join('.') + ' ' + issue.message)
  }
  // appStateIngressSchema accepts legacy partial snapshots. Never let such a
  // snapshot replace the full local data space, even if it contains tasks.
  check(s.schemaVersion && s.settings?.planName && s.dayConfigs && s.timer && Array.isArray(s.settings.customSubjects)
    && ['goals', 'assignments', 'calendarConstraints', 'acceptedConstraintExceptions', 'reviewRecords', 'changeEvents',
      'intakeBatches', 'dailyPlanBaselines', 'planVersions', 'replanHistory', 'conflictBackups'].every(key => Array.isArray(s[key])),
  '需要完整的学习计划和历史版本')
  check(s.timer.accumulatedSeconds >= 0 && typeof s.timer.running === 'boolean'
    && (!s.timer.running || (s.timer.assignmentId && s.timer.startedAt != null)), '计时状态不完整')
  const groupIds = new Set(s.taskGroups.map(item => item.id))
  const taskIds = new Set(s.assignments.map(item => item.id))
  check(!s.timer.assignmentId || taskIds.has(s.timer.assignmentId), '找不到正在计时的任务')
  for (const goal of s.goals) {
    for (const id of [...goal.linkedTaskGroupIds, ...goal.completionConditions.map(c => c.groupId)])
      check(groupIds.has(id), goal.title + ' 引用了不存在的任务组 ' + id)
    for (const id of goal.linkedAssignmentIds) check(taskIds.has(id), goal.title + ' 引用了不存在的任务 ' + id)
  }
  for (const task of s.assignments) {
    check(Number.isSafeInteger(task.actualMinutes) && task.actualMinutes >= 0, task.id + ' 实际分钟无效')
    check(Array.isArray(task.timeEntries) && Number.isSafeInteger(task.index) && task.index > 0
      && Number.isSafeInteger(task.estimatedMinutes) && task.estimatedMinutes >= 0 && Number.isInteger(task.progress)
      && task.status && typeof task.locked === 'boolean', task.id + ' 任务字段不完整')
  }
  validateLocalDependencies(s.taskGroups, s.assignments)
}

function metadata(items, tabularKeys) {
  const omit = new Set(['id', ...tabularKeys])
  return items.map(item => [item.id, Object.fromEntries(Object.entries(item).filter(([k]) => !omit.has(k)))])
}

function archived(group) {
  return group.status === 'archived' || Boolean(group.hidden && !group.hiddenStandalone)
}

function recorded(entry) {
  return entry.source === 'inferred' ? 0 : entry.minutes
}

export function encode(s) {
  validateState(s)
  const { assignments: tasks, taskGroups: groups, goals, settings: { customSubjects, ...settings }, ...rest } = s
  const byGroup = new Map(groups.map(g => [g.id, g]))
  const records = tasks.flatMap(t => t.timeEntries.map(e => ({ ...e, task: t.id })))
  const linked = (key, id) => goals.filter(g => g[key].includes(id)).map(g => g.id).join(';')
  const tables = {
    科目: unique([...customSubjects, ...groups.map(g => g.subject), ...tasks.filter(t => !t.groupId).map(t => t.subject)].filter(Boolean)).map(v => [v]),
    目标: goals.map(g => [g.id, g.title, g.desiredDate, g.latestDate, g.description, g.priority, bool(g.status === 'archived')]),
    任务组: groups.map(g => [g.id, g.title, g.subject, linked('linkedTaskGroupIds', g.id), g.prerequisiteGroupIds?.join(';'),
      g.notes, bool(archived(g)), g.priority, g.deadline]),
    任务: tasks.map(t => [t.id, t.title, byGroup.get(t.groupId)?.subject || t.subject || '其他', t.groupId,
      linked('linkedAssignmentIds', t.id), t.scheduledDate, t.estimatedMinutes, t.prerequisiteTaskIds?.join(';'),
      t.progress, t.index, t.notes, bool(t.locked), t.deadline]),
    学习记录: records.map(e => [e.id, e.task, e.date, e.minutes, e.source,
      e.countInStatistics == null ? '' : bool(e.countInStatistics), e.createdAt]),
  }
  const extra = {
    version: 1, rest, settings,
    groups: metadata(groups, ['title', 'subject', 'priority', 'notes', 'quantity', 'prerequisiteGroupIds', 'deadline']),
    // Previous link order and progress are needed to retain the original
    // conditions and append status events only for genuine CSV edits.
    goals: metadata(goals, ['title', 'desiredDate', 'latestDate', 'description', 'priority']),
    tasks: metadata(tasks, ['title', 'subject', 'groupId', 'scheduledDate', 'estimatedMinutes', 'prerequisiteTaskIds',
      'index', 'notes', 'locked', 'deadline', 'timeEntries', 'actualMinutes', 'standalone']),
    records: metadata(records, ['task', 'date', 'minutes', 'source', 'countInStatistics', 'createdAt']),
    offsets: tasks.map(t => [t.id, t.actualMinutes - t.timeEntries.reduce((n, e) => n + recorded(e), 0)]).filter(([, v]) => v),
  }
  const files = Object.fromEntries(Object.entries(tables).map(([k, rows]) => [k + '.csv', stringify([columns[k], ...rows])]))
  files['设置.json'] = JSON.stringify(extra, null, 2) + '\n'
  return files
}

function restoreOrder(previous = [], current) {
  const keep = new Set(current)
  return unique([...previous.filter(id => keep.has(id)), ...current])
}

function metadataMap(entries, label, numeric = false) {
  check(Array.isArray(entries) && entries.every(pair => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string'
    && (numeric ? Number.isSafeInteger(pair[1]) : pair[1] && typeof pair[1] === 'object' && !Array.isArray(pair[1]))),
  '设置.json 的' + label + '元数据不完整')
  const map = new Map(entries)
  check(entries.length === map.size, '设置.json 的' + label + '有重复编号')
  return map
}

export function decode(files) {
  const meta = JSON.parse(files['设置.json'])
  check(meta.version === 1 && meta.settings && meta.rest?.timer, '设置文件格式不正确')
  const table = k => rowsOf(files[k + '.csv'], k)
  const subjects = table('科目').map(r => r.科目)
  const oldGoals = metadataMap(meta.goals, '目标')
  const oldGroups = metadataMap(meta.groups, '任务组')
  const oldTasks = metadataMap(meta.tasks, '任务')
  const oldRecords = metadataMap(meta.records, '学习记录')
  const offsets = metadataMap(meta.offsets, '时间差', true)
  const now = new Date().toISOString()
  const goals = table('目标').map(r => {
    const id = r.目标ID, old = oldGoals.get(id)
    return {
      createdAt: now, updatedAt: now, ...old, id, title: required(r.目标名称, id),
      desiredDate: iso(r.期望完成日), latestDate: iso(r.截止日期) ?? '', description: r.说明 || undefined,
      priority: priority(r.优先级), status: flag(r.归档) ? 'archived' : old?.status === 'completed' ? 'completed' : 'active',
      linkedTaskGroupIds: [], linkedAssignmentIds: [], completionConditions: [],
    }
  })
  const goalMap = new Map(goals.map(g => [g.id, g]))
  function connect(list, id, key) {
    for (const ref of ids(list)) {
      const goal = goalMap.get(ref)
      check(goal, id + ' 引用了不存在的目标 ' + ref)
      goal[key].push(id)
    }
  }
  const groups = table('任务组').map(r => {
    const id = r.任务组ID, old = oldGroups.get(id)
    connect(r.目标ID, id, 'linkedTaskGroupIds')
    const inactive = flag(r.归档)
    const changed = !old || archived(old) !== inactive
    return {
      unitMinutes: 30, targetDate: '', dueDate: '', countInStats: true, createdAt: now, ...old,
      id, title: required(r.任务组名称, id), subject: r.科目 || '其他', priority: priority(r.优先级),
      notes: r.备注 || undefined, prerequisiteGroupIds: ids(r.前置组ID), deadline: iso(r.截止日期), quantity: 0,
      hidden: changed ? inactive || Boolean(old?.hiddenStandalone) : old.hidden,
      status: changed ? inactive ? 'archived' : 'active' : old.status,
    }
  })
  const byGroup = new Map(groups.map(g => [g.id, g]))
  const tasks = table('任务').map((r, i) => {
    const id = r.任务ID, old = oldTasks.get(id), groupId = r.任务组ID, group = byGroup.get(groupId)
    if (group) group.quantity++
    connect(r.目标ID, id, 'linkedAssignmentIds')
    const progress = integer(r.进度, id + ' 进度', 0, 0, 100)
    const changed = old ? old.progress !== progress : progress > 0
    const status = !changed && old ? old.status : progress === 100 ? 'done' : progress ? 'partial' : 'todo'
    const item = {
      scheduleSource: 'manual', intentStrength: 'manual', createdAt: now, ...old,
      id, groupId, standalone: !groupId || Boolean(group?.hiddenStandalone), subject: group?.subject || r.科目 || '其他',
      title: required(r.任务名称, id), scheduledDate: iso(r.计划日期), deadline: iso(r.截止日期),
      estimatedMinutes: integer(r.预计分钟, id + ' 预计分钟', 30), prerequisiteTaskIds: ids(r.前置任务ID),
      progress, status, index: integer(r.顺序, id + ' 顺序', i + 1, 1), notes: r.备注 || undefined, locked: flag(r.锁定),
      timeEntries: [], actualMinutes: offsets.get(id) ?? 0,
    }
    if (changed) {
      const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date(now))
      const source = status === 'done' ? 'completion' : progress ? 'partial' : 'reopen'
      item.statusHistory = [...(old?.statusHistory ?? []), { id: randomUUID(), date, createdAt: now, status, progress, source }]
      item.updatedAt = now
      item.completedAt = status === 'done' ? date + 'T12:00:00.000Z' : undefined
      item.remainingMinutes = status === 'done' ? 0 : undefined
    }
    return item
  })
  for (const goal of goals) {
    const old = oldGoals.get(goal.id)
    const previouslyLinked = new Set(old?.linkedTaskGroupIds)
    goal.linkedAssignmentIds = restoreOrder(old?.linkedAssignmentIds, goal.linkedAssignmentIds)
    goal.linkedTaskGroupIds = restoreOrder(old?.linkedTaskGroupIds, goal.linkedTaskGroupIds)
    goal.completionConditions = (old?.completionConditions ?? []).filter(c =>
      !previouslyLinked.has(c.groupId) || goal.linkedTaskGroupIds.includes(c.groupId))
    for (const groupId of goal.linkedTaskGroupIds) {
      if (!previouslyLinked.has(groupId) && !goal.completionConditions.some(c => c.groupId === groupId))
        goal.completionConditions.push({ id: randomUUID(), groupId, mode: 'all' })
    }
  }
  const byTask = new Map(tasks.map(t => [t.id, t]))
  const records = table('学习记录')
  for (const r of records) {
    const id = r.记录ID, task = byTask.get(r.任务ID)
    check(task, '学习记录 ' + id + ' 找不到任务 ' + r.任务ID)
    const minutes = integer(r.分钟, id + ' 分钟'), date = iso(r.日期)
    check(['', 'manual', 'timer', 'finish', 'inferred'].includes(r.来源), '无效的学习记录来源 ' + id)
    check(date || r.创建时间, id + ' 请填写学习日期或创建时间')
    const createdAt = r.创建时间 || date + 'T12:00:00.000Z'
    check(dateSchema.safeParse(createdAt.slice(0, 10)).success && Number.isFinite(Date.parse(createdAt)), '无效的创建时间 ' + id)
    const record = {
      ...oldRecords.get(id), id, minutes, date, createdAt, source: r.来源 || undefined,
      countInStatistics: r.计入统计 === '' ? undefined : flag(r.计入统计),
    }
    task.timeEntries.push(record)
    task.actualMinutes += recorded(record)
  }
  // Reject a truncated spreadsheet (including a saved header-only file).
  // Intentional removals go through a versioned application write.
  for (const [name, old, current] of [['任务', oldTasks, byTask], ['任务组', oldGroups, byGroup], ['目标', oldGoals, goalMap],
    ['学习记录', oldRecords, new Map(records.map(r => [r.记录ID, r]))]]) {
    for (const id of old.keys()) check(current.has(id), name + '.csv 缺少原编号 ' + id + '，请检查表格是否完整')
  }
  const state = {
    ...meta.rest, settings: { ...meta.settings, customSubjects: unique([...subjects, ...groups.map(g => g.subject), ...tasks.map(t => t.subject)]) },
    goals, taskGroups: groups, assignments: tasks,
  }
  validateState(state)
  return state
}

export function createTableStore(directory) {
  return diskStore(directory, { names, encode, decode, updateGoalAndGroupLifecycle, validateState })
}
