import { useState } from 'react'
import { Check, FolderPlus, Pencil, Plus, RotateCcw, Search, Timer } from 'lucide-react'
import type { AppState, Assignment, Goal, TaskGroup } from '../types'
import { useApp } from '../AppContext'
import { minutesText, todayISO } from '../lib/date'
import { goalProgress } from '../lib/goals'
import { archivedGroup, subjectsOf, type LocalEdit } from './LocalEditDialog'
import { LocalIntake } from './LocalIntake'
import '../local-editor.css'

export { LocalEditDialog, type LocalEdit } from './LocalEditDialog'

interface EditorProps {
  page: 'tasks' | 'goals' | 'intake'
  open: (item: LocalEdit) => void
  onTimer: (id: string) => void
}

export function LocalEditor({ page, open, onTimer }: EditorProps) {
  if (page === 'intake') return <LocalIntake />
  if (page === 'goals') return <Goals open={open} />
  return <Tasks open={open} onTimer={onTimer} />
}

function Deadline({ date, done }: { date?: string; done?: boolean }) {
  if (!date) return null
  const overdue = !done && date < todayISO()
  return <span className={overdue ? 'le-late' : ''}>{overdue ? '已过截止日 ' : '截止 '}{date}</span>
}

function Progress({ count, total }: { count: number; total: number }) {
  return <div className="le-progress">
    <progress value={count} max={total || 1} aria-label="完成进度" />
    <span>{total ? count + ' / ' + total + ' 已完成' : '暂无任务'}</span>
  </div>
}

function TaskLinks({ tasks, open }: { tasks: Assignment[]; open: EditorProps['open'] }) {
  if (!tasks.length) return null
  return <details className="le-members">
    <summary>查看 {tasks.length} 项任务</summary>
    <div>{tasks.map(t => <button key={t.id} onClick={() => open({ kind: 'task', id: t.id })}>
      <span>{t.title}</span><small>{t.scheduledDate ?? '待安排'} · {t.progress}%</small>
    </button>)}</div>
  </details>
}

function GoalSummary({ state, goal, open }: { state: AppState; goal: Goal; open: EditorProps['open'] }) {
  const info = goalProgress(state, goal)
  const ids = new Set(info.countedAssignmentIds)
  const tasks = state.assignments.filter(task => ids.has(task.id))
  return <article className="le-summary">
    <header>
      <h2>{goal.title}</h2>
      <button className="text-button" onClick={() => open({ kind: 'goal', id: goal.id })}><Pencil size={15}/>编辑</button>
    </header>
    {goal.description && <p>{goal.description}</p>}
    <div className="le-meta">
      {goal.status === 'archived' && <span>已归档</span>}
      <span>{goal.linkedTaskGroupIds.length} 个任务组 · 直接关联 {goal.linkedAssignmentIds.length} 项</span>
      {goal.desiredDate && <span>期望 {goal.desiredDate}</span>}
      <Deadline date={goal.latestDate} done={info.completed} />
      {info.completed && info.actualCompletionDate && <span>完成于 {info.actualCompletionDate}</span>}
      {!info.completed && info.expectedCompletion && <span className={info.latestRisk || info.desiredRisk ? 'le-late' : ''}>预计 {info.expectedCompletion} 完成</span>}
    </div>
    <Progress count={info.completedCount} total={info.requiredCount} />
    <TaskLinks tasks={tasks} open={open} />
  </article>
}

function Goals({ open }: Pick<EditorProps, 'open'>) {
  const { state } = useApp()
  const [archived, setArchived] = useState(false)
  const goals = state.goals.filter(g => (g.status === 'archived') === archived)
  return <section className="le">
    <div className="le-tools">
      <div className="segmented-control">
        <button aria-pressed={!archived} className={archived ? '' : 'active'} onClick={() => setArchived(false)}>我的目标</button>
        <button aria-pressed={archived} className={archived ? 'active' : ''} onClick={() => setArchived(true)}>已归档</button>
      </div>
      <button className="primary-button le-end" onClick={() => open({ kind: 'goal' })}><Plus size={17}/>新增目标</button>
    </div>
    {goals.map(goal => <GoalSummary key={goal.id} state={state} goal={goal} open={open} />)}
    {!goals.length && <div className="empty-state">{archived ? '暂无归档目标' : '暂无目标，新增后可以关联任务和任务组。'}</div>}
  </section>
}

function GroupSummary({ group, state, open }: { group: TaskGroup; state: AppState; open: EditorProps['open'] }) {
  const tasks = state.assignments.filter(t => t.groupId === group.id).sort((a, b) => a.index - b.index)
  const completed = tasks.filter(t => t.status === 'done').length
  const prerequisites = state.taskGroups.filter(g => group.prerequisiteGroupIds?.includes(g.id))
  const goals = state.goals.filter(g => g.linkedTaskGroupIds.includes(group.id))
  return <article className="le-summary">
    <header>
      <span className="subject-pill">{group.subject}</span><h2>{group.title}</h2>
      {!archivedGroup(group) && <button className="text-button" onClick={() => open({ kind: 'task', groupId: group.id })}><Plus size={16}/>添加任务</button>}
      <button className="text-button" onClick={() => open({ kind: 'group', id: group.id })}><Pencil size={15}/>编辑</button>
    </header>
    <div className="le-meta">
      {archivedGroup(group) && <span>已归档</span>}
      <span>预计 {minutesText(tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0))}</span>
      <span>实际 {minutesText(tasks.reduce((sum, task) => sum + task.actualMinutes, 0))}</span>
      <Deadline date={group.deadline} done={tasks.length > 0 && tasks.length === completed} />
      {prerequisites.length > 0 && <span>前置组：{prerequisites.map(g => g.title).join('、')}</span>}
      {goals.length > 0 && <span>目标：{goals.map(g => g.title).join('、')}</span>}
    </div>
    <Progress count={completed} total={tasks.length} />
    <TaskLinks tasks={tasks} open={open} />
  </article>
}

function Tasks({ open, onTimer }: Pick<EditorProps, 'open' | 'onTimer'>) {
  const { state, applyLocalBatch } = useApp()
  const [showGroups, setShowGroups] = useState(false)
  const [archived, setArchived] = useState(false)
  const [subject, setSubject] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('全部')
  const [selection, setSelection] = useState<string[]>([])
  const [date, setDate] = useState(todayISO)
  const [error, setError] = useState('')
  const groups = new Map(state.taskGroups.map(g => [g.id, g]))
  const map = new Map(state.assignments.map(t => [t.id, t]))
  const matches = (...fields: (string | undefined)[]) => fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())
  const visibleGroups = state.taskGroups.filter(g => !g.hiddenStandalone && archivedGroup(g) === archived
    && (!subject || g.subject === subject) && matches(g.subject, g.title, g.notes, g.id))
  const subjectOf = (t: Assignment) => groups.get(t.groupId)?.subject || t.subject || '其他'
  const tasks = state.assignments.filter(t => !archivedGroup(groups.get(t.groupId))
    && (!subject || subjectOf(t) === subject) && matches(t.title, t.notes, subjectOf(t), groups.get(t.groupId)?.title, t.id))
  const predicates: Record<string, (task: Assignment) => boolean> = {
    全部: () => true,
    未完成: t => t.status !== 'done',
    待安排: t => !t.scheduledDate && t.status !== 'done',
    独立任务: t => !t.groupId || Boolean(groups.get(t.groupId)?.hiddenStandalone),
    已完成: t => t.status === 'done',
  }
  const visible = tasks.filter(predicates[filter]).sort((a,b) => (a.scheduledDate ?? '9999-12-31').localeCompare(b.scheduledDate ?? '9999-12-31') || a.index - b.index)
  const selected = visible.filter(t => selection.includes(t.id))

  function update(ids: string[], patch: { progress?: number; scheduledDate?: string | null }) {
    try {
      applyLocalBatch({ tasks: ids.map(id => ({ id, ...patch })) })
      setSelection([])
      setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '任务未更新。') }
  }
  return <section className="le">
    <div className="le-tools" onChange={() => setSelection([])}>
      <div className="segmented-control">
        <button aria-pressed={!showGroups} className={showGroups ? '' : 'active'} onClick={() => setShowGroups(false)}>任务</button>
        <button aria-pressed={showGroups} className={showGroups ? 'active' : ''} onClick={() => { setShowGroups(true); setSelection([]) }}>任务组</button>
      </div>
      <label className="le-search"><Search size={17}/><input type="search" placeholder="搜索任务、科目或 ID" aria-label="搜索任务或任务组" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <select value={subject} aria-label="科目筛选" onChange={e => setSubject(e.target.value)}>
        <option value="">全部科目</option>
        {subjectsOf(state).map(name => <option key={name}>{name}</option>)}
      </select>
      {showGroups && <label className="toggle-label"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />只看归档</label>}
      <button className="secondary-button le-end" onClick={() => open({ kind: 'group' })}><FolderPlus size={17}/>新增任务组</button>
    </div>
    {showGroups ? <>
      {visibleGroups.map(g => <GroupSummary key={g.id} group={g} open={open} state={state} />)}
      {!visibleGroups.length && <div className="empty-state">没有符合条件的任务组</div>}
    </> : <>
      <div className="le-filters">
        {Object.entries(predicates).map(([name, match]) => <button key={name} aria-pressed={name === filter}
          onClick={() => { setFilter(name); setSelection([]) }}>{name} <span>{tasks.filter(match).length}</span></button>)}
      </div>
      {error && <p role="alert" className="le-error">{error}</p>}
      {!!visible.length ? <div className="le-list">
        <div className="le-actions">
          <label><input type="checkbox" checked={selected.length === visible.length} onChange={e => setSelection(e.target.checked ? visible.map(t => t.id) : [])} />
            {selected.length ? '已选 ' + selected.length + ' 项' : '全选'}</label>
          {!!selected.length && <>
            <input type="date" aria-label="批量改期日期" value={date} onChange={e => setDate(e.target.value)} />
            <button className="secondary-button" disabled={!date} onClick={() => update(selected.map(t => t.id), { scheduledDate: date })}>改到这天</button>
            <button className="text-button" onClick={() => update(selected.map(t => t.id), { scheduledDate: null })}>移至待安排</button>
            <button className="text-button" onClick={() => update(selected.map(t => t.id), { progress: 100 })}>批量完成</button>
          </>}
        </div>
        {visible.map(task => {
          const group = groups.get(task.groupId)
          const done = task.status === 'done'
          const needs = [
            ...(task.prerequisiteTaskIds ?? []).map(id => map.get(id)).filter(t => t && t.status !== 'done').map(t => t?.title),
            ...(group?.prerequisiteGroupIds ?? []).map(id => groups.get(id)).filter(g => g && g.status !== 'completed').map(g => g?.title),
          ]
          const title = (done ? '重新打开' : '完成') + '「' + task.title + '」'
          return <article className="le-row" key={task.id}>
            <input type="checkbox" aria-label={'选择' + task.title} checked={selection.includes(task.id)}
              onChange={e => setSelection(e.target.checked ? [...selection, task.id] : selection.filter(id => id !== task.id))} />
            <button className="le-open" onClick={() => open({ kind: 'task', id: task.id })}>
              <strong>{task.title}</strong>
              <span className="le-meta">
                <span>{subjectOf(task)}</span>
                {group && !group.hiddenStandalone && <span>{group.title}</span>}
                <span>预计 {minutesText(task.estimatedMinutes)}</span>
                {task.actualMinutes > 0 && <span>实际 {minutesText(task.actualMinutes)}</span>}
                <Deadline date={task.deadline ?? group?.deadline} done={done} />
                {!done && !!needs.length && <span className="le-late">前置未完成：{needs.join('、')}</span>}
              </span>
            </button>
            <div className="le-row-detail"><span>{task.scheduledDate || '待安排'}</span><small>{done ? '已完成' : task.progress + '%'}</small></div>
            <div className="le-buttons">
              {!done && <button className="icon-button" title="计时" aria-label={'计时「' + task.title + '」'} onClick={() => onTimer(task.id)}><Timer size={17}/></button>}
              <button className="icon-button" title={title} aria-label={title} onClick={() => update([task.id], { progress: done ? 0 : 100 })}>
                {done ? <RotateCcw size={16}/> : <Check size={17}/>}
              </button>
            </div>
          </article>
        })}
      </div> : <div className="empty-state">没有符合条件的任务</div>}
    </>}
  </section>
}
