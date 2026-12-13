import { useState } from 'react'
import { useApp } from '../AppContext'
import type { AppState, TaskGroup } from '../types'
import { Modal } from './Modal'

export type LocalEdit = { kind: 'task' | 'group' | 'goal'; id?: string; date?: string; groupId?: string }

export function archivedGroup(group?: TaskGroup) {
  return Boolean(group && (group.status === 'archived' || (group.hidden && !group.hiddenStandalone)))
}

export function subjectsOf(state: AppState) {
  const subjects = [...state.settings.customSubjects, ...state.taskGroups.map(group => group.subject)]
  for (const task of state.assignments) if (!task.groupId && task.subject) subjects.push(task.subject)
  return [...new Set(subjects)].filter(Boolean)
}

type Choice = { id: string; title: string; detail?: string; archived?: boolean }
function Links({ label, choices, selected, onChange }: {
  label: string; choices: Choice[]; selected: string[]; onChange: (ids: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const ids = new Set(selected)
  const keyword = query.toLowerCase().trim()
  const visible = choices.filter(row => (ids.has(row.id) || !row.archived)
    && [row.id, row.title, row.detail].some(text => text?.toLowerCase().includes(keyword)))
  const names = choices.filter(row => ids.has(row.id)).map(row => row.title)
  return <details className="le-links">
    <summary>{label} <span>{!names.length ? '未选' : names.length > 1 ? names.length + ' 项' : names[0]}</span></summary>
    {choices.length > 6 && <input type="search" aria-label={'搜索' + label} placeholder="搜索名称、科目或 ID" value={query}
      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} onChange={e => setQuery(e.target.value)} />}
    <div>
      {visible.map(row => <label key={row.id}>
        <input type="checkbox" checked={ids.has(row.id)}
          onChange={e => onChange(e.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id))} />
        <span>{row.title}{row.archived && '（已归档）'}<small>{[row.detail, row.id].filter(Boolean).join(' · ')}</small></span>
      </label>)}
      {!visible.length && <p>{keyword ? '没有匹配项' : '暂无可选项'}</p>}
    </div>
  </details>
}

const labels = { task: '任务', group: '任务组', goal: '目标' }
const priorities = { 5: '核心', 3: '高', 2: '中', 1: '低', 0: '可选' }

export function LocalEditDialog({ item, onClose }: { item: LocalEdit; onClose: () => void }) {
  const { state, applyLocalBatch } = useApp()
  // External table changes invalidate an open form. Never merge a stale form over newer records.
  const [base] = useState(state)
  const { kind, id } = item
  const task = kind === 'task' ? base.assignments.find(t => t.id === id) : undefined
  const group = kind === 'group' ? base.taskGroups.find(g => g.id === id) : undefined
  const goal = kind === 'goal' ? base.goals.find(g => g.id === id) : undefined
  const initial = task ?? group ?? goal
  const [groupId, setGroupId] = useState(task?.groupId ?? item.groupId ?? '')
  const [goalIds, setGoalIds] = useState(() => base.goals.filter(g => id && (kind === 'task'
    ? g.linkedAssignmentIds.includes(id) : g.linkedTaskGroupIds.includes(id))).map(g => g.id))
  const [groupLinks, setGroupLinks] = useState(goal?.linkedTaskGroupIds ?? group?.prerequisiteGroupIds ?? [])
  const [taskLinks, setTaskLinks] = useState(goal?.linkedAssignmentIds ?? task?.prerequisiteTaskIds ?? [])
  const [subject, setSubject] = useState(group?.subject ?? task?.subject ?? base.taskGroups.find(g => g.id === groupId)?.subject ?? '')
  const [error, setError] = useState('')
  const groups = new Map(base.taskGroups.map(g => [g.id, g]))
  const parent = groups.get(groupId)
  const inheritedSubject = parent && !parent.hiddenStandalone ? parent.subject : undefined
  const groupChoices = base.taskGroups.filter(g => g.id !== group?.id && (!g.hiddenStandalone || groupLinks.includes(g.id)))
    .map(g => ({ id: g.id, title: g.title, detail: g.subject, archived: archivedGroup(g) }))
  const taskChoices = base.assignments.filter(t => t.id !== task?.id).map(t => {
    const parent = groups.get(t.groupId)
    return { id: t.id, title: t.title, detail: [parent?.subject ?? t.subject, t.scheduledDate].filter(Boolean).join(' · '), archived: archivedGroup(parent) }
  })
  const goalChoices = base.goals.map(g => ({ id: g.id, title: g.title, detail: g.latestDate, archived: g.status === 'archived' }))
  const stale = state !== base || Boolean(id && !initial)
  const archived = group ? archivedGroup(group) : goal?.status === 'archived'
  const nextIndex = base.assignments.reduce((n, t) => t.groupId === groupId ? Math.max(n, t.index + 1) : n, 1)

  function save(form: HTMLFormElement) {
    if (stale) return
    const values = new FormData(form)
    const value = (key: string) => String(values.get(key) ?? '')
    const title = value('title').trim()
    if (!title) return setError('请填写名称。')
    const common = { id, title, priority: Number(value('priority')) }
    const archive = values.has('archived')
    const notes = value('notes')
    const deadline = value('deadline') || null
    const subjectName = inheritedSubject || subject.trim() || '其他'
    try {
      if (kind === 'goal') {
        applyLocalBatch({ goals: [{ ...common, description: notes, archived: archive, latestDate: deadline,
          desiredDate: value('desiredDate') || null, linkedTaskGroupIds: groupLinks, linkedAssignmentIds: taskLinks }] })
      } else if (kind === 'group') {
        applyLocalBatch({ groups: [{ ...common, notes, subject: subjectName, deadline, prerequisiteGroupIds: groupLinks, goalIds,
          ...(archive !== archived ? { archived: archive } : {}) }] })
      } else {
        const minutes = Number(value('estimatedMinutes'))
        applyLocalBatch({ tasks: [{ ...common, notes, subject: subjectName, groupId, deadline, goalIds,
          scheduledDate: value('scheduledDate') || null, progress: Number(value('progress')), index: Number(value('index')),
          prerequisiteTaskIds: taskLinks, ...(minutes === task?.estimatedMinutes ? {} : { estimatedMinutes: minutes }) }] })
      }
      onClose()
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败，请检查输入。') }
  }

  return <Modal open mobileFullscreen className="le-dialog" title={(id ? '编辑' : '新增') + labels[kind]} onClose={onClose} footer={<>
    {(stale || error) && <p role="alert" className="le-error">{stale ? '计划已更新。请重新打开编辑窗口，核对最新内容。' : error}</p>}
    <div className="modal-actions">
      <button className="secondary-button" onClick={onClose}>取消</button>
      <button type="submit" form="local-editor-form" className="primary-button" disabled={stale}>保存{labels[kind]}</button>
    </div></>}>
    <form id="local-editor-form" className="le-form" onSubmit={e => { e.preventDefault(); save(e.currentTarget) }}>
      <label className="field le-full"><span>{labels[kind]}名称</span>
        <input name="title" required defaultValue={initial?.title} placeholder={kind === 'task' ? '例如：线性表 · 选择题 1–15' : ''} />
      </label>
      {kind === 'task' && <label className="field"><span>所属任务组</span>
        <select value={groupId} onChange={e => setGroupId(e.target.value)}>
          <option value="">独立任务</option>
          {base.taskGroups.filter(g => g.id === task?.groupId || (!archivedGroup(g) && !g.hiddenStandalone)).map(g =>
            <option key={g.id} value={g.id}>{g.hiddenStandalone ? '独立任务（原有）' : g.subject + ' · ' + g.title}</option>)}
        </select>
      </label>}
      {kind !== 'goal' && <label className="field"><span>科目</span>
        <input list="le-subjects" value={inheritedSubject ?? subject} readOnly={Boolean(inheritedSubject)} placeholder="其他" onChange={e => setSubject(e.target.value)} />
        <datalist id="le-subjects">{subjectsOf(base).map(name => <option key={name} value={name} />)}</datalist>
      </label>}
      {kind === 'task' && <>
        <label className="field"><span>计划日期（留空待安排）</span><input name="scheduledDate" type="date" defaultValue={task?.scheduledDate ?? item.date} /></label>
        <label className="field"><span>预计分钟</span><input name="estimatedMinutes" type="number" required min={0} defaultValue={task?.estimatedMinutes ?? 30} /></label>
        <label className="field"><span>进度（%）</span><input name="progress" type="number" required min={0} max={100} defaultValue={task?.progress ?? 0} /></label>
        <label className="field"><span>顺序</span><input name="index" type="number" required min={1} defaultValue={task?.index ?? nextIndex} /></label>
      </>}
      {kind === 'goal' && <label className="field"><span>期望完成日</span><input name="desiredDate" type="date" defaultValue={goal?.desiredDate} /></label>}
      <label className="field"><span>截止日期</span><input name="deadline" type="date" defaultValue={goal?.latestDate ?? task?.deadline ?? group?.deadline} /></label>
      <label className="field"><span>优先级</span>
        <select name="priority" defaultValue={initial?.priority ?? parent?.priority ?? 3}>
          {[5, 3, 2, 1, 0].map(value => <option key={value} value={value}>{priorities[value as keyof typeof priorities]}</option>)}
        </select>
      </label>
      <div className="le-full le-relations">
        {kind !== 'goal' && <Links label={kind === 'task' ? '直接关联目标' : '关联目标'} choices={goalChoices} selected={goalIds} onChange={setGoalIds} />}
        {kind !== 'task' && <Links label={kind === 'goal' ? '关联任务组' : '前置任务组'} choices={groupChoices} selected={groupLinks} onChange={setGroupLinks} />}
        {kind !== 'group' && <Links label={kind === 'goal' ? '直接关联任务' : '前置任务'} choices={taskChoices} selected={taskLinks} onChange={setTaskLinks} />}
      </div>
      <label className="field le-full"><span>{kind === 'goal' ? '说明' : '备注'}</span>
        <textarea rows={2} name="notes" defaultValue={goal?.description ?? task?.notes ?? group?.notes} />
      </label>
      {id && kind !== 'task' && <label className="toggle-label le-full"><input type="checkbox" name="archived" defaultChecked={archived} />归档{labels[kind]}{kind === 'group' && '（同时隐藏组内任务）'}</label>}
      {id && <small className="le-full">{labels[kind]} ID：{id}</small>}
    </form>
  </Modal>
}
