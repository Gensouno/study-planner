import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppState } from '../types'
import { loadTableCache, saveTableCache, type TableCache } from './db'
import { appStateIngressSchema } from './state-schema'

import { desktop } from '../platform/desktop'
import { buildBlankState } from './seed'

export const localTables = desktop || import.meta.env.MODE === 'local-api' || import.meta.env.MODE === 'local-offline'
const fallback = import.meta.env.MODE === 'local-offline'

export interface TableHistory { id: string; createdAt: string; reason: string; taskCount: number }
interface DiskResult { revision: string; state?: AppState; missing?: boolean; directory?: string }
interface Status {
  mode: 'loading' | 'synced' | 'saving' | 'offline' | 'error' | 'conflict' | 'locked'
  directory?: string
  message?: string
  dirty?: boolean
}

class DiskError extends Error {
  constructor(message: string, readonly status: number, readonly revision?: string) { super(message) }
}

async function request<T>(action: string, body: object = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api/local-plan/browser/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new DiskError('本地服务暂时无法连接', 0)
  }
  const result = await response.json()
  if (!response.ok) throw new DiskError(result.error || '表格读取失败', response.status, result.revision)
  return result
}

export async function tableHistory() {
  return (await request<{ history: TableHistory[] }>('history')).history
}

// One writer per browser profile. Disk changes from the CLI and spreadsheet
// editors are protected independently by the store's compare-and-swap.
class TableSession {
  private cache?: TableCache
  private invalidRevision?: string
  private busy = false
  private changed = false
  private blocked = false
  private stopped = false
  private interval?: number
  private pendingCache = false
  private previousMode?: Status['mode']

  constructor(private adopt: (state: AppState) => void, private report: (status: Status) => void) {}

  private status(mode: Status['mode'], message?: string) {
    if (mode === 'synced' && this.previousMode === mode) return
    this.previousMode = mode
    if (!this.stopped) this.report({ mode, message, dirty: this.cache?.dirty, directory: this.cache?.directory })
  }

  private warn = (event: BeforeUnloadEvent) => {
    if (this.pendingCache) { event.preventDefault(); event.returnValue = true }
  }

  async start() {
    try {
      this.cache = await loadTableCache()
      if (this.stopped) return
      if (this.cache && !appStateIngressSchema.safeParse(this.cache.state).success) {
        throw new Error('离线副本格式异常，已暂停同步。请先检查浏览器数据。')
      }
      if (desktop) {
        // The single native window owns a separate WKWebView IndexedDB.
        // Never bootstrap it from Chrome, a remote service or the user's CSV.
        this.cache ??= { revision: 'desktop', state: buildBlankState(), dirty: false, directory: '' }
        this.adopt(this.cache.state)
        window.addEventListener('beforeunload', this.warn)
        this.status('synced')
        return
      }
      if (this.cache) this.adopt(this.cache.state)
      window.addEventListener('beforeunload', this.warn)
      if (fallback) {
        this.status('offline', this.cache ? undefined : '此浏览器尚未缓存本地表格，请重新连接。')
        return
      }
      // At startup the disk wins even if the cached revision looks current.
      // An offline draft must instead pass CAS against its own original base.
      await this.sync(this.cache?.dirty ? undefined : 'reload')
      if (this.stopped) return
      this.interval = window.setInterval(this.poll, 3000)
      window.addEventListener('focus', this.poll)
    } catch (error) {
      this.status('error', String(error))
    }
  }

  stop() {
    this.stopped = true
    window.clearInterval(this.interval)
    window.removeEventListener('focus', this.poll)
    window.removeEventListener('beforeunload', this.warn)
  }

  private poll = () => {
    // Keep an open form on its original revision. Its save still checks the
    // disk version, so edits made elsewhere can never be applied underneath it.
    if (document.activeElement?.matches('input:not([type]),input[type=text],textarea,[contenteditable="true"]')) return
    if ((this.blocked && (this.cache?.dirty || !this.invalidRevision)) || document.querySelector('[role="dialog"]') || document.hidden) return
    void this.sync()
  }

  edit(state: AppState) {
    if (!this.cache || this.stopped) throw new Error('表格尚未载入')
    this.cache = { ...this.cache, state, dirty: true }
    this.changed = this.pendingCache = true
    this.status('saving')
    // Timer stop + recording the result are one UI action, not two disk writes.
    queueMicrotask(() => { void this.sync() })
  }

  private async accept(result: DiskResult) {
    const { state, revision } = result
    if (!state || !revision) throw new Error('本地服务未返回完整计划。')
    const parsed = appStateIngressSchema.safeParse(state)
    if (!parsed.success) throw new DiskError('表格格式错误：' + parsed.error.issues[0].path.join('.'), 422, revision)
    this.cache = { revision, state, dirty: false, directory: result.directory ?? this.cache?.directory ?? '' }
    this.invalidRevision = undefined
    this.blocked = this.pendingCache = false
    this.adopt(state)
    await saveTableCache(this.cache)
  }

  private async load(force: boolean) {
    const before = this.cache
    // The copy consumes the existing shared directory. Its own browser
    // profile is never a source for initializing or re-creating those tables.
    let result: DiskResult
    for (let attempt = 0; ; attempt++) {
      try {
        result = await request<DiskResult>('read', { revision: force ? undefined : before?.revision })
        break
      } catch (error) {
        // A read can cross the other process's short transaction lock.
        // Never retry a write after a revision mismatch.
        if (!(error instanceof DiskError) || error.status !== 409 || attempt >= 4) throw error
        await new Promise(resolve => setTimeout(resolve, 200))
        if (this.stopped || this.cache !== before) return
      }
    }
    if (this.stopped || this.cache !== before) return
    if (result.missing) throw new Error('找不到「学习计划数据」目录。请恢复原目录后重试。')
    if (!force && document.querySelector('[role="dialog"]')) return
    if (result.state) await this.accept(result)
    else if (!before || result.revision !== before.revision || force) throw new Error('没有收到有效的表格版本。')
    this.invalidRevision = undefined
    this.blocked = false
  }

  private async save() {
    const snapshot = this.cache!
    if (desktop) {
      const saved = { ...snapshot, dirty: false }
      await saveTableCache(saved)
      if (snapshot === this.cache) {
        this.cache = saved
        this.pendingCache = false
      }
      return
    }
    // Journal the exact base revision with the draft before attempting I/O.
    await saveTableCache(snapshot)
    if (snapshot !== this.cache || this.stopped) return
    this.pendingCache = false
    if (fallback) return
    const { revision } = await request<DiskResult>('write', { revision: snapshot.revision, state: snapshot.state })
    if (!revision) throw new Error('未确认表格版本，请重新读取。')
    if (this.stopped) return
    this.cache = { ...this.cache, revision, dirty: snapshot !== this.cache }
    await saveTableCache(this.cache)
    this.invalidRevision = undefined
    this.blocked = false
  }

  async sync(action?: 'reload' | 'restore', id?: string) {
    if (this.busy || this.stopped) return
    this.busy = true
    this.changed = false
    try {
      if (desktop) {
        if (action === 'reload') { window.location.reload(); return }
        if (this.cache?.dirty) await this.save()
      } else if (action === 'restore') {
        if (this.cache?.dirty) throw new Error('请先处理未同步的修改。')
        const revision = this.invalidRevision ?? this.cache?.revision
        if (!revision) throw new Error('请先重新读取表格。')
        const result = await request<DiskResult>('restore', { revision, id })
        if (!this.stopped && !this.changed) await this.accept(result)
      } else if (action === 'reload') await this.load(true)
      else if (this.cache?.dirty) await this.save()
      else await this.load(false)
      if (!this.changed) this.status(fallback ? 'offline' : 'synced')
    } catch (error) {
      if (error instanceof DiskError && error.status === 0) {
        this.status('offline', error.message)
      } else {
        this.blocked = true
        const conflict = error instanceof DiskError && error.status === 409
        this.invalidRevision = error instanceof DiskError ? error.revision : undefined
        this.status(conflict ? 'conflict' : 'error', error instanceof Error ? error.message : String(error))
      }
    } finally {
      this.busy = false
      if (this.changed) void this.sync()
    }
  }
}

export function useLocalPlanApi(adopt: (state: AppState) => void) {
  const [status, report] = useState<Status>({ mode: 'loading' })
  const session = useRef<TableSession>()
  useEffect(() => {
    if (!localTables) return
    const controller = new AbortController()
    const { signal } = controller
    let release: () => void
    const lifetime = new Promise<void>(resolve => { release = resolve })
    // Queue behind the current editor, including while it is offline. A quick
    // reload usually gets the lock before the waiting notice needs to appear.
    const notice = window.setTimeout(() => report({ mode: 'locked' }), 300)
    // StrictMode tears down the first effect before the browser grants a lock.
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const start = async () => {
          if (signal.aborted) return
          window.clearTimeout(notice)
          report({ mode: 'loading' })
          // Read the latest cache only after the previous window has released it.
          session.current = new TableSession(adopt, report)
          void session.current.start()
          await lifetime
        }
        // Native single-instance enforcement is independent of Web Locks,
        // which are not available on every WebKit custom scheme.
        if (desktop) await start()
        else await navigator.locks.request('study-planner:tables', { signal }, start)
      } catch (error) {
        window.clearTimeout(notice)
        if (!signal.aborted) report({ mode: 'error', message: String(error) })
      }
    })
    return () => {
      window.clearTimeout(notice)
      controller.abort()
      session.current?.stop()
      session.current = undefined
      release()
    }
  }, [adopt])
  const edit = useCallback((state: AppState) => session.current!.edit(state), [])
  const sync = useCallback((action?: 'reload' | 'restore', id?: string) => session.current?.sync(action, id), [])
  return { ...status, edit, sync }
}
