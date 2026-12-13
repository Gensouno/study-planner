// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppProvider } from '../src/AppContext'
import { TableBoundary } from '../src/components/TableBoundary'
import { loadTableCache, saveTableCache } from '../src/lib/db'
import { buildBlankState } from '../src/lib/seed'

vi.hoisted(() => { vi.stubEnv('MODE', 'local-api') })
vi.mock('../src/lib/db', () => ({ loadTableCache: vi.fn(), saveTableCache: vi.fn() }))

let grant: () => void
const request = vi.fn((_name: string, { signal }: LockOptions, enter: () => Promise<void>) =>
  new Promise<void>((resolve, reject) => {
    signal!.addEventListener('abort', () => reject(signal!.reason), { once: true })
    grant = () => resolve(enter())
  })
)

beforeEach(() => {
  document.title = '学习计划'
  vi.stubGlobal('navigator', { locks: { request } })
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ revision: 'next' })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openSecondWindow() {
  const view = render(<StrictMode><AppProvider><TableBoundary>可编辑</TableBoundary></AppProvider></StrictMode>)
  await screen.findByRole('status')
  expect(document.title).toBe('学习计划 · 等待接续')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(request).toHaveBeenCalledTimes(1)
  const [name, options] = request.mock.calls[0]
  expect(name).toBe('study-planner:tables')
  expect(options.ifAvailable).not.toBe(true)
  expect(options.steal).not.toBe(true)
  expect(loadTableCache).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
  return { ...view, signal: options.signal! }
}

it('waits without opening a second editor and picks up the last offline draft on handoff', async () => {
  const { unmount } = await openSecondWindow()
  const state = buildBlankState()
  vi.mocked(loadTableCache).mockResolvedValueOnce({ revision: 'base', state, dirty: true, directory: 'test' })
  await act(async () => { grant() })
  expect(screen.getByText('可编辑')).toBeTruthy()
  expect(document.title).toBe('学习计划')
  expect(fetch).toHaveBeenCalledWith('/api/local-plan/browser/write', expect.objectContaining({
    body: JSON.stringify({ revision: 'base', state }),
  }))
  expect(saveTableCache).toHaveBeenLastCalledWith(expect.objectContaining({ revision: 'next', dirty: false }))
  unmount()
  await request.mock.results[0].value
})

it('cancels the queued lock request when the extra window goes away', async () => {
  const { unmount, signal } = await openSecondWindow()
  unmount()
  expect(signal.aborted).toBe(true)
  expect(document.title).toBe('学习计划')
  expect(saveTableCache).not.toHaveBeenCalled()
})
