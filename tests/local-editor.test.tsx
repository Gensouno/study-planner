// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { buildBlankState } from '../src/lib/seed'
import { parseLocalPlanBatch, prepareLocalPlanBatch } from '../src/lib/local-plan-batch'
import { previewLocalIntake, worksheetText } from '../src/lib/local-intake'
import { LocalEditDialog, LocalEditor } from '../src/components/LocalEditor'

let state = buildBlankState()
function applyLocalBatch(body: object) {
  const parsed = parseLocalPlanBatch({ ...body, revision: 'test' })
  if (!parsed.success) throw parsed.error
  state = prepareLocalPlanBatch(state, parsed.data).next
}
vi.mock('../src/AppContext', () => ({ useApp: () => ({ state, applyLocalBatch }) }))

beforeEach(() => { state = buildBlankState() })
afterEach(cleanup)

it('saves a long independent task without creating a group, then permits a same-day prerequisite and stable rename', () => {
  const view = render(<LocalEditDialog item={{ kind: 'task', date: '2030-02-26' }} onClose={vi.fn()}/>)
  fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '第一课' } })
  fireEvent.change(screen.getByLabelText('预计分钟'), { target: { value: '3000' } })
  fireEvent.change(screen.getByLabelText('科目'), { target: { value: '数据结构' } })
  fireEvent.click(screen.getByText('保存任务'))
  expect(state.assignments).toHaveLength(1)
  expect(state.assignments[0]).toMatchObject({ title: '第一课', groupId: '', estimatedMinutes: 3000, subject: '数据结构', scheduledDate: '2030-02-26' })
  expect(state.taskGroups).toHaveLength(0)
  view.unmount()
  const another = render(<LocalEditDialog item={{ kind: 'task', date: '2030-02-26' }} onClose={vi.fn()}/>)
  fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '第二课' } })
  fireEvent.click(screen.getByText('前置任务'))
  fireEvent.click(screen.getByLabelText(/第一课/))
  fireEvent.click(screen.getByText('保存任务'))
  const second = state.assignments[1]
  expect(second.prerequisiteTaskIds).toEqual([state.assignments[0].id])
  another.unmount()
  render(<LocalEditDialog item={{ kind: 'task', id: second.id }} onClose={vi.fn()}/>)
  fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '选择题' } })
  fireEvent.change(screen.getByLabelText(/计划日期/), { target: { value: '' } })
  fireEvent.click(screen.getByText('保存任务'))
  expect(state.assignments).toHaveLength(2)
  expect(state.assignments[1].id).toBe(second.id)
  expect(state.assignments[1].scheduledDate).toBeUndefined()
  expect(state.assignments[1].title).toBe('选择题')
})

it('links a goal to an empty group and to individual tasks, displaying unique progress', () => {
  const view = render(<LocalEditDialog item={{ kind: 'group' }} onClose={vi.fn()}/>)
  fireEvent.change(screen.getByLabelText('任务组名称'), { target: { value: '基础题' } })
  fireEvent.click(screen.getByText('保存任务组'))
  expect(state.taskGroups[0].quantity).toBe(0)
  view.unmount()
  applyLocalBatch({ tasks: [{ title: '练习', groupId: state.taskGroups[0].id, progress: 100 }, { title: '复盘' }] })
  const goal = render(<LocalEditDialog item={{ kind: 'goal' }} onClose={vi.fn()}/>)
  fireEvent.change(screen.getByLabelText('目标名称'), { target: { value: '完成第一轮' } })
  fireEvent.click(screen.getByText('关联任务组'))
  fireEvent.click(screen.getByLabelText(/基础题/))
  fireEvent.click(screen.getByText('直接关联任务'))
  fireEvent.click(screen.getByLabelText(/练习/))
  fireEvent.click(screen.getByLabelText(/复盘/))
  fireEvent.click(screen.getByText('保存目标'))
  goal.unmount()
  render(<LocalEditor page="goals" open={vi.fn()} onTimer={vi.fn()}/>)
  expect(screen.getByText('1 / 2 已完成')).toBeTruthy()
})

it('excludes archived records and wires timer, unscheduled task filter, and batch rescheduling', () => {
  applyLocalBatch({ groups: [{ id: 'old', title: '原分组', archived: true }], tasks: [
    { id: 'a', title: '旧任务', groupId: 'old' }, { id: 'b', title: '待处理' },
  ] })
  const onTimer = vi.fn()
  render(<LocalEditor page="tasks" open={vi.fn()} onTimer={onTimer}/>)
  expect(screen.queryByText('旧任务')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /待安排 1/ }))
  fireEvent.click(screen.getByLabelText('计时「待处理」'))
  expect(onTimer).toHaveBeenCalledWith('b')
  fireEvent.click(screen.getByLabelText('全选'))
  fireEvent.change(screen.getByLabelText('批量改期日期'), { target: { value: '2031-01-01' } })
  fireEvent.click(screen.getByText('改到这天'))
  expect(state.assignments.map(t => t.scheduledDate)).toEqual([undefined, '2031-01-01'])
  expect(state.taskGroups[0].status).toBe('archived')
})

it('does not apply a stale edit dialog or import preview after external refresh', () => {
  const view = render(<LocalEditDialog item={{ kind: 'task' }} onClose={vi.fn()}/>)
  state = buildBlankState()
  view.rerender(<LocalEditDialog item={{ kind: 'task' }} onClose={vi.fn()}/>)
  expect(screen.getByText('保存任务').hasAttribute('disabled')).toBe(true)
  view.unmount()
  const intake = render(<LocalEditor page="intake" open={vi.fn()} onTimer={vi.fn()}/>)
  fireEvent.change(screen.getByLabelText('粘贴任务或表格'), { target: { value: '甲\n乙' } })
  fireEvent.click(screen.getByText('预览录入'))
  expect(state.assignments).toHaveLength(0)
  state = buildBlankState()
  intake.rerender(<LocalEditor page="intake" open={vi.fn()} onTimer={vi.fn()}/>)
  expect(screen.getByText('确认录入').hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByText('预览录入'))
  fireEvent.click(screen.getByText('确认录入'))
  expect(state.assignments.map(t => t.title)).toEqual(['甲','乙'])
})

it('previews CSV/TSV and spreadsheet rows preserving dates, direct links, quotes, multiline notes, and existing minutes', () => {
  applyLocalBatch(previewLocalIntake(state, '目标ID,目标名称\ng,总复习').body)
  applyLocalBatch(previewLocalIntake(state, '任务组ID,任务组名称,目标ID\nempty,错题,g').body)
  const input = worksheetText([
    ['任务ID','任务名称','计划日期','预计分钟','前置任务ID','目标ID','备注'],
    ['a','网课',new Date('2030-11-03T00:00Z'),2000,'','g','第一行,含"引号"\n第二行'],
    ['b','试题',new Date('2030-11-03T00:00Z'),20,'a','',''],
  ])
  const result = previewLocalIntake(state, input)
  expect(state.assignments).toHaveLength(0)
  applyLocalBatch(result.body)
  expect(state.taskGroups).toHaveLength(1)
  expect(state.taskGroups[0].quantity).toBe(0)
  expect(state.goals[0]).toMatchObject({ linkedTaskGroupIds: ['empty'], linkedAssignmentIds: ['a'] })
  expect(state.assignments[0]).toMatchObject({ groupId: '', scheduledDate: '2030-11-03', notes: '第一行,含"引号"\n第二行' })
  expect(state.assignments[1].prerequisiteTaskIds).toEqual(['a'])
  applyLocalBatch(previewLocalIntake(state, '任务ID\t任务名称\t计划日期\t预计分钟\na\t改名\t\t').body)
  expect(state.assignments).toHaveLength(2)
  expect(state.assignments[0].title).toBe('改名')
  expect(state.assignments[0].scheduledDate).toBeUndefined()
  expect(state.assignments[0].estimatedMinutes).toBe(2000)
})

it.each([
  '任务ID,任务名称\nx,甲\nx,乙',
  '任务名称,计划日期\n甲,2027-02-29',
  '任务名称,任务组ID\n甲,unknown',
  '任务名称,备注\n甲,"未闭合',
  '任务名称,进度\n甲,101',
  '任务ID,任务名称,前置任务ID\nx,甲,y\ny,乙,x',
])('rejects invalid input without replacing state: %s', input => {
  expect(() => previewLocalIntake(state, input)).toThrow()
  expect(state.assignments).toEqual([])
})
