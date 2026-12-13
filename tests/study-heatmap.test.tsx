// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { StudyHeatmap } from '../src/components/StudyHeatmap'
import { dateRange, fmtDate, fmtWeekday, setNowProvider } from '../src/lib/date'

afterEach(cleanup)

function days(start: string, end: string) {
  return dateRange(start, end).map(date => ({
    date, label: fmtDate(date) + ' · ' + fmtWeekday(date),
    actual: 0, planned: 0, plannedTasks: 0, workloadCompletion: 0,
  }))
}

it('pages across years and leap days without inventing selectable days outside the plan', () => {
  setNowProvider(() => new Date(2028, 1, 12, 9))
  const select = vi.fn()
  const { container } = render(<StudyHeatmap rows={days('2027-12-30', '2028-03-02')} onSelect={select}/>)
  const headings = () => screen.getAllByRole('heading', { level: 4 }).map(el => el.textContent)
  expect(headings()).toEqual(['2028年1月', '2028年2月'])
  expect(container.querySelectorAll('.heat-day')).toHaveLength(60)
  expect(container.querySelector('[aria-current="date"]')?.getAttribute('aria-label')).toContain('2月12日')
  fireEvent.click(screen.getByRole('button', { name: '下一个月' }))
  expect(headings()).toEqual(['2028年2月', '2028年3月'])
  expect(container.querySelectorAll('.heat-day')).toHaveLength(31)
  expect((screen.getByRole('button', { name: '下一个月' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: /2月29日/ }))
  expect(select).toHaveBeenCalledWith('2028-02-29')
  fireEvent.click(screen.getByRole('button', { name: '今天' }))
  fireEvent.click(screen.getByRole('button', { name: '上一个月' }))
  expect(headings()).toEqual(['2027年12月', '2028年1月'])
  expect(container.querySelectorAll('.heat-day')).toHaveLength(33)
  expect((screen.getByRole('button', { name: '上一个月' }) as HTMLButtonElement).disabled).toBe(true)
})

it('separates recorded minutes from weighted completion and marks planned days even at zero minutes', () => {
  setNowProvider(() => new Date(2026, 11, 12, 9))
  const rows = days('2026-12-03', '2026-12-14')
  Object.assign(rows[0], { planned: 30, plannedTasks: 1, workloadCompletion: 100 })
  Object.assign(rows[1], { planned: 90, plannedTasks: 2, actual: 75, workloadCompletion: 0 })
  Object.assign(rows[11], { planned: 180, plannedTasks: 2 })
  render(<StudyHeatmap rows={rows} onSelect={vi.fn()}/>)
  expect(screen.queryByRole('button', { name: '下一个月' })).toBeNull()
  const first = screen.getByRole('button', { name: /12月3日/ })
  const second = screen.getByRole('button', { name: /12月4日/ })
  expect(first.dataset.planned).toBe('true')
  expect(first.dataset.level).toBe('0')
  expect(second.dataset.level).toBe('5')
  expect(screen.getByText('学习 1 天 · 1小时15分钟')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '完成率' }))
  expect(first.dataset.level).toBe('5')
  expect(second.dataset.level).toBe('0')
  expect(screen.getByText('截至今天 25%')).toBeTruthy()
  const future = screen.getByRole('button', { name: /12月14日/ })
  expect(future.dataset.future).toBe('true')
  expect(future.getAttribute('aria-label')).not.toContain('完成率 0%')
  fireEvent.keyDown(first, { key: 'ArrowRight' })
  expect(document.activeElement).toBe(second)
  fireEvent.keyDown(second, { key: 'ArrowDown' })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /12月11日/ }))
})
