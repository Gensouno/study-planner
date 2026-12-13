// @vitest-environment jsdom
import { useEffect } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppProvider } from '../src/AppContext'
import App from '../src/App'
import { buildBlankState } from '../src/lib/seed'
import { setNowProvider } from '../src/lib/date'
import { prepareLocalPlanBatch } from '../src/lib/local-plan-batch'
import { buildCalendarCsv } from '../src/lib/exports'
import type { AppState } from '../src/types'

const write = vi.fn()
let plan: AppState
const today = '2026-12-12'

vi.mock('../src/lib/use-local-plan-api', () => ({
  localTables: true,
  useLocalPlanApi: (adopt: (plan: AppState) => void) => {
    useEffect(() => adopt(plan), [adopt])
    return { mode: 'synced', edit: write }
  },
}))

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  HTMLElement.prototype.scrollIntoView = vi.fn()
  setNowProvider(() => new Date(2026, 11, 12, 8))
  const state = buildBlankState()
  state.settings.startDate = '2026-12-01'
  state.settings.endDate = '2026-12-31'
  plan = prepareLocalPlanBatch(state, {
    revision: 'test',
    groups: [{ id: 'g', title: '已归档组', archived: true }],
    tasks: [
      { id: 'a', groupId: 'g', title: '已归档内容', scheduledDate: today },
      { id: 'b', title: '独立练习', subject: '数据结构', estimatedMinutes: 1800, scheduledDate: today },
    ],
  }).next
  plan.dailyPlanBaselines = [{ id: 'd', date: today, capturedAt: today + 'T01:00:00Z', assignments: [] }]
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('uses the original month and seven-day views; a date edit keeps independent and archived rows intact', async () => {
  render(<AppProvider><App /></AppProvider>)
  const nav = await screen.findByRole('navigation')
  fireEvent.click(within(nav).getByText('月历'))
  expect(document.querySelectorAll('.calendar-cell:not(.outside)')).toHaveLength(31)
  expect(screen.queryByText('已归档内容')).toBeNull()
  fireEvent.click(screen.getByText('独立练习'))
  const monthDialog = screen.getByRole('dialog', { name: '任务设置' })
  expect(monthDialog.classList.contains('modal-card')).toBe(true)
  fireEvent.change(within(monthDialog).getByLabelText('任务标题'), { target: { value: '不要保存' } })
  fireEvent.click(monthDialog.parentElement!)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '周' }))
  expect(document.querySelectorAll('.calendar-week-day')).toHaveLength(7)
  expect(screen.getByText('12月6日－12月12日')).toBeTruthy()
  expect(write).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('独立练习'))
  const weekDialog = screen.getByRole('dialog', { name: '任务设置' })
  expect(weekDialog.classList.contains('modal-card')).toBe(true)
  expect((within(weekDialog).getByLabelText('任务标题') as HTMLInputElement).value).toBe('独立练习')
  fireEvent.change(screen.getByLabelText('移动到'), { target: { value: '2026-12-14' } })
  fireEvent.click(weekDialog.parentElement!)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(write).toHaveBeenCalledTimes(1)
  const saved = write.mock.calls[0][0]
  expect(saved.taskGroups).toHaveLength(1)
  expect(saved.assignments[0]).toEqual(plan.assignments[0])
  expect(saved.assignments[1]).toMatchObject({ groupId: '', scheduledDate: '2026-12-14', estimatedMinutes: 1800 })
  const csv = buildCalendarCsv(saved, { start: today, end: '2026-12-14' })
  expect(csv).toContain('独立练习')
  expect(csv).not.toContain('已归档内容')
})

it('dismisses only the group preview, then task settings, then the calendar day without writing', async () => {
  write.mockClear()
  plan = prepareLocalPlanBatch(plan, {
    revision: 'test',
    groups: [{ id: 'unit', title: '栈与队列', subject: '数据结构' }],
  }).next
  render(<AppProvider><App /></AppProvider>)
  fireEvent.click(within(await screen.findByRole('navigation')).getByText('月历'))
  fireEvent.click(screen.getByText('独立练习').closest('.calendar-cell')!)
  const day = screen.getByRole('dialog')
  fireEvent.click(within(day).getByText('独立练习'))
  const task = screen.getByRole('dialog', { name: '任务设置' })
  const title = within(task).getByLabelText('任务标题') as HTMLInputElement
  fireEvent.change(title, { target: { value: '未提交的标题' } })
  fireEvent.change(within(task).getByLabelText('所属任务组'), { target: { value: 'unit' } })
  const preview = screen.getByRole('dialog', { name: /更换任务组/ })
  fireEvent.click(preview.parentElement!)
  expect(screen.getAllByRole('dialog')).toEqual([day, task])
  expect(title.value).toBe('未提交的标题')
  fireEvent.click(task.parentElement!)
  expect(screen.getByRole('dialog')).toBe(day)
  expect(document.body.style.overflow).toBe('hidden')
  fireEvent.click(day.parentElement!)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.body.style.overflow).not.toBe('hidden')
  expect(write).not.toHaveBeenCalled()
})

it('opens the statistics day in the same centered modal and dismisses it without a plan write', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  render(<AppProvider><App /></AppProvider>)
  fireEvent.click(within(await screen.findByRole('navigation')).getByText('统计'))
  const summary = await screen.findByText('查看连续记录和学习热力图')
  fireEvent.click(summary)
  const heat = within(screen.getByRole('group', { name: '2026年12月' }))
  fireEvent.click(heat.getByRole('button', { name: /12月12日/ }))
  const heatDay = screen.getByRole('dialog', { name: '12月12日执行详情' })
  expect(heatDay.classList.contains('modal-card')).toBe(true)
  fireEvent.click(heatDay.parentElement!)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(await screen.findByRole('button', { name: '表格' }))
  fireEvent.click(screen.getByRole('cell', { name: '12.12' }))
  const day = screen.getByRole('dialog', { name: '12月12日执行详情' })
  expect(day.classList.contains('modal-card')).toBe(true)
  expect(day.parentElement?.classList.contains('modal-backdrop')).toBe(true)
  expect(within(day).getByText(/当日真实实际/)).toBeTruthy()
  fireEvent.click(day.parentElement!)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(write).not.toHaveBeenCalled()
})

it('previews an independent addition without writing, then commits it once through the shared table journal', async () => {
  render(<AppProvider><App /></AppProvider>)
  fireEvent.click(await screen.findByRole('button', { name: '添加任务' }))
  fireEvent.click(screen.getByText('添加任务并安排'))
  fireEvent.click(screen.getByText('独立任务'))
  fireEvent.change(screen.getByLabelText('任务标题'), { target: { value: '单项复习' } })
  fireEvent.click(screen.getByText('生成安排预览'))
  expect(write).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('确认并保存'))
  expect(write).toHaveBeenCalledTimes(1)
  const saved = write.mock.calls[0][0]
  expect(saved.assignments.slice(0, 2)).toEqual(plan.assignments)
  expect(saved.assignments[2]).toMatchObject({ title: '单项复习', groupId: '', scheduledDate: today })
  expect(saved.taskGroups).toHaveLength(1)
  expect(saved.planVersions.length).toBe(plan.planVersions.length + 1)
})

it('imports one row per action in the original intake page; only confirmation creates tasks, groups and goals', async () => {
  write.mockClear()
  render(<AppProvider><App /></AppProvider>)
  const nav = await screen.findByRole('navigation')
  fireEvent.click(within(nav).getByText('录入'))
  fireEvent.click(await screen.findByRole('button', { name: '新建录入批次' }))
  fireEvent.click(await screen.findByText('自然语言 / 粘贴清单'))
  const paste = within(screen.getByRole('dialog'))
  fireEvent.change(paste.getByRole('textbox'), { target: { value: '观看第 3 节网课 45 分钟\n做第 1-20 题 30 分钟\n复习日语单词 15 分钟' } })
  fireEvent.click(paste.getByText('解析并预览'))
  expect((screen.getByLabelText('第 1 行录入类型') as HTMLSelectElement).value).toBe('single')
  expect(screen.getByText(/任务 3 项 · 任务组 0 个 · 目标 0 个/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('统一所属任务组'), { target: { value: '栈与队列' } })
  fireEvent.change(screen.getByLabelText('统一目标名称'), { target: { value: '完成一轮复习' } })
  fireEvent.click(screen.getByText('应用到全部行'))
  fireEvent.change(screen.getByLabelText('第 3 行所属任务组'), { target: { value: '' } })
  expect(screen.getByText(/任务 3 项 · 任务组 1 个 · 目标 1 个/)).toBeTruthy()
  write.mockClear()
  fireEvent.click(screen.getByText('加入当前批次'))
  expect(write).toHaveBeenCalledTimes(1)
  const staged: AppState = write.mock.calls[0][0]
  expect(staged.assignments).toEqual(plan.assignments)
  expect(staged.taskGroups).toEqual(plan.taskGroups)
  expect(staged.goals).toEqual(plan.goals)
  expect(staged.intakeBatches.at(-1)?.taskGroups.map(item => item.kind)).toEqual(['single', 'single', 'single'])
  fireEvent.click(screen.getByText('生成排期预览'))
  expect(write).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('应用预览中的改动'))
  expect(write).toHaveBeenCalledTimes(2)
  const saved: AppState = write.mock.calls[1][0]
  expect(saved.taskGroups).toHaveLength(plan.taskGroups.length + 1)
  const group = saved.taskGroups.at(-1)!
  expect(group).toMatchObject({ title: '栈与队列', quantity: 2 })
  const imported = saved.assignments.slice(plan.assignments.length)
  expect(imported.map(task => task.groupId)).toEqual([group.id, group.id, ''])
  expect(imported.map(task => task.estimatedMinutes)).toEqual([45, 30, 15])
  expect(saved.goals[0].linkedAssignmentIds).toEqual(imported.map(task => task.id))
})

it('edits one Today task in place from the gear or title; cancel is inert, save and undo are atomic', async () => {
  write.mockClear()
  plan = prepareLocalPlanBatch(plan, {
    revision: 'test',
    groups: [{ id: 'unit', title: '栈与队列', subject: '数据结构' }],
    tasks: [{ id: 'sibling', title: '组内原任务', groupId: 'unit', index: 4 }],
    goals: [{ id: 'goal', title: '第一轮复习', linkedTaskGroupIds: ['unit'] }],
  }).next
  render(<AppProvider><App /></AppProvider>)
  const gear = await screen.findByRole('button', { name: '任务设置：独立练习' })
  fireEvent.click(gear)
  let form = within(screen.getByRole('dialog', { name: '任务设置' }))
  expect((form.getByLabelText('预计时长（分钟）') as HTMLInputElement).value).toBe('1800')
  expect(form.queryByText(/已归档组/)).toBeNull()
  fireEvent.change(form.getByLabelText('任务名称'), { target: { value: '不用保存' } })
  fireEvent.click(form.getByText('取消'))
  expect(write).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '独立练习' }))
  form = within(screen.getByRole('dialog'))
  expect((form.getByLabelText('任务名称') as HTMLInputElement).value).toBe('独立练习')
  fireEvent.change(form.getByLabelText('任务名称'), { target: { value: '听第 3 节网课' } })
  fireEvent.change(form.getByLabelText('所属任务组'), { target: { value: 'unit' } })
  expect(form.getByText(/组内目标：第一轮复习/)).toBeTruthy()
  fireEvent.change(form.getByLabelText('预计时长（分钟）'), { target: { value: '45' } })
  fireEvent.change(form.getByLabelText('计划日期'), { target: { value: '2026-12-17' } })
  fireEvent.change(form.getByLabelText('备注'), { target: { value: '看完后做题' } })
  fireEvent.change(form.getByLabelText('截止日期'), { target: { value: '2026-12-21' } })
  expect(write).not.toHaveBeenCalled()
  fireEvent.click(form.getByText('保存修改'))
  expect(write).toHaveBeenCalledTimes(1)
  const saved: AppState = write.mock.calls[0][0]
  expect(saved.assignments).toHaveLength(plan.assignments.length)
  expect(saved.assignments[1]).toMatchObject({
    id: 'b', title: '听第 3 节网课', scheduledDate: '2026-12-17', previousDate: today,
    estimatedMinutes: 45, groupId: 'unit', index: 5, standalone: false, subject: '数据结构',
    deadline: '2026-12-21', notes: '看完后做题',
  })
  expect(saved.assignments[2]).toEqual(plan.assignments[2])
  expect(saved.taskGroups[1].quantity).toBe(2)
  expect(screen.queryByRole('button', { name: '听第 3 节网课' })).toBeNull()
  fireEvent.click(within(document.querySelector('.action-result-toast') as HTMLElement).getByText('撤销'))
  expect(screen.getByRole('button', { name: '独立练习' })).toBeTruthy()
  expect(write.mock.calls.at(-1)![0].assignments).toEqual(plan.assignments)
})

it('detaches a grouped task, preserves its time and progress, and allows an empty planned date', async () => {
  write.mockClear()
  plan = prepareLocalPlanBatch(plan, {
    revision: 'test', groups: [{ id: 'unit', title: '单元', subject: '408' }],
    tasks: [{ id: 'b', groupId: 'unit', progress: 35 }],
  }).next
  const current = plan.assignments[1]
  current.actualMinutes = 23
  current.timeEntries = [{ id: 'entry', source: 'timer', date: today, minutes: 23, createdAt: plan.updatedAt }]
  render(<AppProvider><App /></AppProvider>)
  fireEvent.click(await screen.findByRole('button', { name: '任务设置：独立练习' }))
  const form = within(screen.getByRole('dialog'))
  fireEvent.change(form.getByLabelText('所属任务组'), { target: { value: '' } })
  fireEvent.change(form.getByLabelText('科目'), { target: { value: '数据结构' } })
  fireEvent.change(form.getByLabelText('优先级'), { target: { value: '5' } })
  fireEvent.change(form.getByLabelText('计划日期'), { target: { value: '' } })
  fireEvent.click(form.getByText('保存修改'))
  const saved: AppState = write.mock.calls[0][0]
  expect(saved.assignments[1]).toMatchObject({
    id: 'b', groupId: '', standalone: true, subject: '数据结构', priority: 5,
    status: 'partial', progress: 35, actualMinutes: 23, timeEntries: current.timeEntries,
    statusHistory: current.statusHistory, estimatedMinutes: 1800,
  })
  expect(saved.assignments[1].scheduledDate).toBeUndefined()
  expect(saved.taskGroups[1].quantity).toBe(0)
})

it.each(['locked', 'timing', 'done'])('preserves the date and execution record of a %s task when editing notes', async mode => {
  write.mockClear()
  const item = plan.assignments[1]
  if (mode === 'locked') item.locked = true
  if (mode === 'timing') plan.timer = { assignmentId: item.id, accumulatedSeconds: 105, running: false }
  if (mode === 'done') {
    item.status = 'done'
    item.progress = 100
    item.completedAt = today + 'T01:30:00.000Z'
  }
  render(<AppProvider><App /></AppProvider>)
  if (mode === 'done') {
    const review = await screen.findByRole('dialog', { name: /结束今天并复盘/ })
    fireEvent.click(within(review).getByRole('button', { name: '关闭' }))
    fireEvent.click(await screen.findByText(/已完成 1 项/, { selector: 'summary' }))
  }
  fireEvent.click(await screen.findByRole('button', { name: '任务设置：独立练习' }))
  const form = within(screen.getByRole('dialog'))
  expect((form.getByLabelText('计划日期') as HTMLInputElement).disabled).toBe(true)
  fireEvent.change(form.getByLabelText('备注'), { target: { value: '补记' } })
  fireEvent.click(form.getByText('保存修改'))
  const saved: AppState = write.mock.calls[0][0]
  expect(saved.assignments[1]).toMatchObject({ ...item, notes: '补记', updatedAt: saved.assignments[1].updatedAt })
  expect(saved.timer).toEqual(plan.timer)
})
