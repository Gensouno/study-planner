import { useState } from 'react'
import { useApp } from '../AppContext'
import type { Priority } from '../types'
import { archivedGroup, subjectsOf } from './LocalEditDialog'
import { Modal } from './Modal'

const priorities: [Priority, string][] = [[5, '核心'], [3, '高'], [2, '中'], [1, '低'], [0, '可选']]

export function TodayTaskSettings({ taskId, onClose, onSaved }: {
  taskId: string
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { state, applyLocalBatch } = useApp()
  const [base] = useState(state)
  const task = base.assignments.find(item => item.id === taskId)
  const originalGroup = base.taskGroups.find(group => group.id === task?.groupId)
  const [groupId, setGroupId] = useState(task?.groupId ?? '')
  const [subject, setSubject] = useState(originalGroup?.subject ?? task?.subject ?? '其他')
  const [priority, setPriority] = useState(originalGroup?.priority ?? task?.priority ?? 3)
  const [error, setError] = useState('')
  if (!task) return null

  const stale = state !== base
  const group = base.taskGroups.find(item => item.id === groupId)
  const linked = base.goals.filter(goal => goal.status !== 'archived' &&
    (goal.linkedTaskGroupIds.includes(groupId) || goal.completionConditions.some(rule => rule.groupId === groupId)))
  const goals = base.goals.filter(goal => goal.status !== 'archived' || goal.linkedAssignmentIds.includes(taskId))
  const dateRestriction = task.status === 'done' ? '已完成的任务保留原日期。如需改期，请先重新打开任务。'
    : task.locked ? '计划日期已锁定。如需改期，请先点击任务右侧的小锁解锁。'
    : base.timer.assignmentId === taskId ? '请先结束这项任务的计时，再修改计划日期。'
    : ''

  const save = (form: HTMLFormElement) => {
    if (stale) return
    const values = new FormData(form)
    const text = (name: string) => String(values.get(name) ?? '')
    const title = text('title').trim()
    if (!title) return setError('请填写任务名称。')
    const duration = Number(text('estimatedMinutes'))
    const date = dateRestriction ? task.scheduledDate : text('scheduledDate') || undefined
    const deadline = text('deadline') || undefined
    const notes = text('notes')
    const goalIds = values.getAll('goal').map(String)
    const changedGoals = goals.some(goal => goalIds.includes(goal.id) !== goal.linkedAssignmentIds.includes(taskId))
    const regrouped = task.groupId !== groupId
    const moved = task.scheduledDate !== date
    // Append to the new group without renumbering or retitling any other task.
    const nextIndex = base.assignments.reduce((n, item) => item.groupId === groupId ? Math.max(n, item.index + 1) : n, 1)
    const patch = {
      ...(title !== task.title ? { title } : {}),
      ...(regrouped ? { groupId, index: nextIndex } : {}),
      ...(!group && (regrouped || priority !== (task.priority ?? 3)) ? { priority } : {}),
      ...((!group || group.hiddenStandalone) && (regrouped || subject.trim() !== (originalGroup?.subject ?? task.subject ?? '其他'))
        ? { subject: subject.trim() || '其他' } : {}),
      ...(moved ? { scheduledDate: date ?? null } : {}),
      ...(duration !== task.estimatedMinutes ? { estimatedMinutes: duration } : {}),
      ...(deadline !== task.deadline ? { deadline: deadline ?? null } : {}),
      ...(notes !== (task.notes ?? '') ? { notes } : {}),
      ...(changedGoals ? { goalIds } : {}),
    }
    if (!Object.keys(patch).length) return onClose()
    try {
      applyLocalBatch({ tasks: [{ id: taskId, ...patch }] })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请检查任务信息。')
      return
    }
    onSaved(moved ? date ? `已将「${title}」移至 ${date}` : `「${title}」已移至未安排` : `已更新「${title}」`)
    onClose()
  }

  return <Modal open mobileFullscreen title="任务设置" className="today-task-settings" onClose={onClose} footer={<>
    {(stale || error) && <p className="form-error" role="alert">{stale ? '计划已更新，请重新打开任务设置，核对最新内容。' : error}</p>}
    <div className="modal-actions">
      <button className="secondary-button" onClick={onClose}>取消</button>
      <button className="primary-button" type="submit" form="today-task-form" disabled={stale}>保存修改</button>
    </div>
  </>}>
    <form id="today-task-form" className="form-grid" onSubmit={event => { event.preventDefault(); save(event.currentTarget) }}>
      <label className="field span-2"><span>任务名称</span><input name="title" required defaultValue={task.title}/></label>
      <label className="field span-2"><span>所属任务组</span>
        <select aria-label="所属任务组" value={groupId} onChange={event => setGroupId(event.target.value)}>
          <option value="">独立任务</option>
          {base.taskGroups.filter(item => item.id === task.groupId ||
            (!archivedGroup(item) && !item.hiddenStandalone && !item.recurring && item.status !== 'completed')).map(item =>
            <option key={item.id} value={item.id}>{item.hiddenStandalone ? '独立任务（原有）' : item.subject + ' · ' + item.title}</option>)}
        </select>
      </label>
      <label className="field"><span>计划日期</span><input type="date" name="scheduledDate" defaultValue={task.scheduledDate} disabled={Boolean(dateRestriction)}/></label>
      <label className="field"><span>预计时长（分钟）</span><input type="number" name="estimatedMinutes" required min={task.estimatedMinutes === 0 ? 0 : 1} defaultValue={task.estimatedMinutes}/></label>
      {dateRestriction && <small className="muted-text span-2">{dateRestriction}</small>}
      <label className="field"><span>科目</span>
        <input list="today-subjects" readOnly={Boolean(group && !group.hiddenStandalone)}
          value={group && !group.hiddenStandalone ? group.subject : subject} onChange={event => setSubject(event.target.value)}/>
        <datalist id="today-subjects">{subjectsOf(base).map(name => <option key={name} value={name}/>)}</datalist>
      </label>
      <label className="field"><span>优先级</span>
        <select aria-label="优先级" disabled={Boolean(group)} value={group?.priority ?? priority} onChange={event => setPriority(Number(event.target.value) as Priority)}>
          {priorities.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {group && !group.hiddenStandalone && <small className="muted-text span-2">科目和优先级跟随任务组。{linked.length > 0 && '组内目标：' + linked.map(goal => goal.title).join('、')}</small>}
      <label className="field span-2"><span>备注</span><textarea aria-label="备注" name="notes" rows={2} defaultValue={task.notes}/></label>
      <details className="form-advanced span-2">
        <summary>截止日期与关联目标</summary>
        <div className="form-grid">
          <label className="field span-2"><span>截止日期</span><input type="date" name="deadline" defaultValue={task.deadline}/></label>
          {goals.length > 0 && <fieldset className="goal-link-field span-2">
            <legend>直接关联目标</legend>
            {goals.map(goal => <label key={goal.id}><input type="checkbox" name="goal" value={goal.id}
              defaultChecked={goal.linkedAssignmentIds.includes(task.id)}/><span>{goal.title}{goal.status === 'archived' && '（已归档）'}</span></label>)}
          </fieldset>}
        </div>
      </details>
    </form>
  </Modal>
}
