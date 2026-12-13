import { SCHEMA_VERSION, type AppState } from '../types'
import { normalizeState } from '../lib/seed'
import { validateStateInput } from '../lib/state-schema'
import { desktop } from './desktop'

export function validateBackup(input: unknown, source: 'json' | 'snapshot') {
  const result = validateStateInput(input, source)
  if (!desktop || !result.data) return result
  const plan = result.data
  const version = plan.schemaVersion ?? plan.version
  const issues: string[] = []
  if (!Number.isInteger(version) || version < 1 || version > SCHEMA_VERSION) issues.push('不支持该备份版本')
  if (version === SCHEMA_VERSION && (!plan.settings || !plan.assignments)) issues.push('缺少计划设置或任务清单')
  for (const rows of [plan.taskGroups, plan.assignments ?? [], plan.goals ?? []]) {
    const ids = rows.map(row => row.id).filter(Boolean)
    if (new Set(ids).size !== ids.length) issues.push('备份中存在重复编号')
  }
  const groups = new Set(plan.taskGroups.map(group => group.id))
  if (plan.assignments?.some(task => task.groupId && !groups.has(task.groupId))) issues.push('任务关联的组不存在')
  if (plan.timer?.assignmentId && !plan.assignments?.some(t => t.id === plan.timer.assignmentId)) issues.push('计时任务不存在')
  return issues.length ? { ...result, success: false, data: undefined, issues } : result
}

// Legacy migrations still use the shared normalizer. For full current desktop
// backups do not apply its rolling-history limits during preview or confirmation.
export function normalizeReplacement(input: AppState): AppState {
  const next = normalizeState(input)
  if (desktop && input.schemaVersion === SCHEMA_VERSION) {
    next.replanHistory = input.replanHistory ?? next.replanHistory
    next.planVersions = input.planVersions ?? next.planVersions
    next.conflictBackups = input.conflictBackups ?? next.conflictBackups
    next.dailyPlanBaselines = input.dailyPlanBaselines ?? next.dailyPlanBaselines
    next.intakeBatches = input.intakeBatches ?? next.intakeBatches
  }
  return next
}
