// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { downloadTextFile } from '../src/lib/exports'

it('keeps ordinary Web downloads on a blob link without native IPC', async () => {
  const createObjectURL = vi.fn(() => 'blob:test')
  const revokeObjectURL = vi.fn()
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.download).toBe('模板.csv')
    expect(this.href).toBe('blob:test')
    expect(this.isConnected).toBe(true)
  })
  vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
  vi.useFakeTimers()
  try {
    expect(await downloadTextFile('模板.csv', '任务,时长', 'text/csv')).toBe(true)
    expect(click).toHaveBeenCalledOnce()
    expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({type:'text/csv;charset=utf-8'}))
    expect(document.querySelector('a[download]')).toBeNull()
    vi.runAllTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test')
  } finally {
    click.mockRestore()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
