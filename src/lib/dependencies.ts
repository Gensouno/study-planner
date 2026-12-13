export interface DependencyNode {
  id: string
  title: string
  prerequisiteGroupIds?: string[]
}

/** Returns each dependency cycle once, including the repeated start node at the end. */
export function detectDependencyCycles(nodes: DependencyNode[]): string[][] {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const state = new Map<string, 0 | 1 | 2>()
  const stack: string[] = []
  const cycles: string[][] = []
  const signatures = new Set<string>()

  const visit = (id: string) => {
    const status = state.get(id) ?? 0
    if (status === 2) return
    if (status === 1) {
      const start = stack.indexOf(id)
      const cycle = [...stack.slice(Math.max(0, start)), id]
      const core = cycle.slice(0, -1)
      const rotations = core.map((_, index) => [...core.slice(index), ...core.slice(0, index)].join('|'))
      const signature = rotations.sort()[0] ?? id
      if (!signatures.has(signature)) { signatures.add(signature); cycles.push(cycle) }
      return
    }
    state.set(id, 1)
    stack.push(id)
    for (const dependencyId of byId.get(id)?.prerequisiteGroupIds ?? []) if (byId.has(dependencyId)) visit(dependencyId)
    stack.pop()
    state.set(id, 2)
  }
  nodes.forEach(node => visit(node.id))
  return cycles
}

export function dependencyCycleLabels(nodes: DependencyNode[]) {
  const byId = new Map(nodes.map(node => [node.id, node.title]))
  return detectDependencyCycles(nodes).map(cycle => cycle.map(id => byId.get(id) ?? id).join(' → '))
}

/**
 * A group finishes after its members and starts after its prerequisite groups.
 * Separate start/finish nodes also catch mixed cycles (a member of a prerequisite
 * group depends on one of the downstream tasks), without expanding every pair.
 * No dates participate in validation. This module is shared by CSV and batch.
 */
export function validateLocalDependencies(
  groups: { id: string; prerequisiteGroupIds?: string[] }[],
  tasks: { id: string; groupId: string; prerequisiteTaskIds?: string[] }[],
): void {
  const graph = new Map<string, string[]>()
  const start = (id: string) => '前置组 ' + id
  const finish = (id: string) => '任务组 ' + id
  const task = (id: string) => '任务 ' + id

  for (const group of groups) {
    graph.set(start(group.id), (group.prerequisiteGroupIds ?? []).map(finish))
    graph.set(finish(group.id), [start(group.id)])
  }
  for (const item of tasks) {
    const edges = (item.prerequisiteTaskIds ?? []).map(task)
    if (item.groupId) {
      const members = graph.get(finish(item.groupId))
      if (!members) throw new Error(`任务 ${item.id} 引用了不存在的任务组 ${item.groupId}`)
      members.push(task(item.id))
      edges.push(start(item.groupId))
    }
    graph.set(task(item.id), edges)
  }

  // An explicit stack also handles long, valid course sequences.
  const done = new Set<string>()
  const active = new Set<string>()
  for (const key of graph.keys()) {
    if (done.has(key)) continue
    const stack = [key]
    while (stack.length) {
      const item = stack[stack.length - 1]
      active.add(item)
      const next = graph.get(item)!.pop()
      if (next === undefined) {
        stack.pop()
        active.delete(item)
        done.add(item)
      } else if (!graph.has(next)) {
        throw new Error(`${item} 的前置项不存在：${next}`)
      } else if (active.has(next)) {
        throw new Error(`前置关系循环：${[...stack.slice(stack.indexOf(next)), next].join(' → ')}`)
      } else if (!done.has(next)) stack.push(next)
    }
  }
}
