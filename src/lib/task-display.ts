import type { Assignment, TaskGroup } from '../types'

export function isVisibleGroup(group?: TaskGroup) {
  return group?.status !== 'archived' && (!group?.hidden || group.hiddenStandalone)
}

// Legacy cards read subject and priority from a group. Supply those display
// fields for a group-free CSV row without ever inserting a group into state.
export function taskCategory(groups: Map<string, TaskGroup>, task: Assignment): TaskGroup {
  return groups.get(task.groupId) ?? {
    id: '', title: '独立任务', subject: task.subject || '其他', priority: task.priority ?? 3,
    unitMinutes: task.estimatedMinutes, quantity: 1, countInStats: true,
    targetDate: '', dueDate: '', hiddenStandalone: true,
  }
}
