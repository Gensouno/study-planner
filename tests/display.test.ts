// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { applyDisplay, defaultDisplay, loadDisplay, saveDisplay } from '../src/lib/display'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('style')
})

it('stores device-only zoom, type size and font and restores the original style', () => {
  const chosen = { zoom: 110, text: 120, font: 'song' }
  expect(saveDisplay(chosen)).toBe(true)
  expect(loadDisplay()).toEqual(chosen)
  const style = document.documentElement.style
  expect(style.getPropertyValue('--ui-zoom')).toBe('1.1')
  expect(style.fontSize).toBe('120%')
  expect(style.fontFamily).toContain('Songti')
  applyDisplay(defaultDisplay)
  expect(style.getPropertyValue('--ui-zoom')).toBe('1')
  expect(style.fontFamily).toBe('')
  expect(style.fontSize).toBe('100%')
})

it('ignores corrupted or unsupported preferences and still applies changes if storage is blocked', () => {
  const get = vi.spyOn(Storage.prototype, 'getItem')
  get.mockReturnValueOnce('{').mockReturnValueOnce('{"font":"constructor","zoom":0,"text":999}')
  expect(loadDisplay()).toEqual(defaultDisplay)
  expect(loadDisplay()).toEqual(defaultDisplay)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('unavailable') })
  expect(saveDisplay({ ...defaultDisplay, text: 110 })).toBe(false)
  expect(document.documentElement.style.fontSize).toBe('110%')
})
