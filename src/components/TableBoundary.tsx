import { useEffect, useState, type ReactNode } from 'react'
import { useApp } from '../AppContext'
import { tableHistory, type TableHistory } from '../lib/use-local-plan-api'
import { desktop } from '../platform/desktop'
import { Modal } from './Modal'

function WaitingForWindow() {
  useEffect(() => {
    const title = document.title
    document.title = '学习计划 · 等待接续'
    return () => { document.title = title }
  }, [])
  return <div className="loading-screen table-window-wait" role="status">
    <h2>学习计划已在另一个窗口打开</h2>
    <p>请从 Chrome 的「窗口」菜单切回原窗口。关闭原窗口后，这里会自动连接。</p>
  </div>
}

// In normal operation this passes the original app through without adding DOM.
export function TableBoundary({ children }: { children: ReactNode }) {
  const { state, tables, ready } = useApp()
  const [history, setHistory] = useState<TableHistory[]>()
  if (tables.mode === 'locked') return <WaitingForWindow />
  if (tables.mode === 'loading') return <div className="loading-screen"><div className="spinner"/><p>正在载入学习计划……</p></div>
  if (tables.mode === 'synced' || tables.mode === 'saving') return <>{children}</>
  if (tables.mode === 'offline' && ready) return <>
    <aside className="local-offline-notice" aria-label="离线模式">
      <span>离线模式 · 可以查看和编辑本机计划</span>
      <button className="text-button" onClick={() => window.location.reload()}>重新连接</button>
    </aside>
    {children}
  </>

  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }))
    link.download = '学习计划-未同步-' + Date.now() + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  function reload() {
    if (tables.mode === 'offline') return window.location.reload()
    if (tables.dirty && !window.confirm('重新读取会放弃未同步的本机修改。请先下载副本以便找回这些记录。继续吗？')) return
    void tables.sync('reload')
  }
  function restore(item: TableHistory) {
    if (!window.confirm('确认将全部计划和学习记录恢复到 ' + new Date(item.createdAt).toLocaleString() + '？')) return
    setHistory(undefined)
    void tables.sync('restore', item.id)
  }
  return <main className="fatal-error-page"><section role="alert">
    <h2>{tables.mode === 'conflict' ? '表格有其他修改，已暂停写入' : desktop ? '无法读写本机计划' : '本地表格未连接'}</h2>
    <p>{tables.message}</p>
    <div className="button-wrap">
      {ready && <button className="secondary-button" onClick={download}>下载本机副本</button>}
      {tables.dirty && <button className="secondary-button" onClick={() => void tables.sync()}>重试保存</button>}
      {!desktop && !tables.dirty && tables.mode === 'error' && <button className="secondary-button" onClick={() => void tableHistory().then(setHistory).catch(e => window.alert(String(e)))}>历史备份</button>}
      <button className="primary-button" onClick={reload}>{tables.mode === 'offline' ? '重新连接' : '重新读取表格'}</button>
    </div>
    <Modal open={!!history} title="恢复完整计划" onClose={() => setHistory(undefined)}>
      {history?.length ? history.map(item => <div className="button-wrap" key={item.id}>
        <span>{new Date(item.createdAt).toLocaleString()} · {item.taskCount} 项任务 · {item.reason}</span>
        <button className="secondary-button" onClick={() => restore(item)}>恢复此版</button>
      </div>) : <p>没有可用的历史备份。</p>}
    </Modal>
  </section></main>
}
