import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { addMonths, endOfMonth, format, getDay, parseISO, startOfMonth } from 'date-fns'
import {
  BarChart3, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Database,
  Download, Inbox, LayoutDashboard, ListTodo, Menu, Pencil, Play, Plus, RotateCcw, Settings, Target,
} from 'lucide-react'
import { useApp } from './AppContext'
import type { AppState, Assignment, TaskGroup } from './types'
import { dateRange, fmtDate, fmtWeekday, minutesText, shiftDate, timestampForDate, todayISO } from './lib/date'
import { addInferredCompletionEntry, appendStatusEvent } from './lib/execution'
import { relevantGoalsForAssignment } from './lib/goals'
import { uid } from './lib/id'
import { aggregateDaily, statisticsView } from './lib/stats'
import { tableHistory, type TableHistory } from './lib/use-local-plan-api'
import { FocusTimerPage } from './components/FocusTimerPage'
import { Modal } from './components/Modal'
import { LocalEditDialog, LocalEditor, type LocalEdit } from './components/LocalEditor'
import './local-workspace.css'

const StatsPage = lazy(() => import('./components/StatsPage').then(module => ({ default: module.StatsPage })))
const navigation = [
  ['today', '今日', LayoutDashboard], ['calendar', '月历', CalendarDays], ['tasks', '任务', ListTodo],
  ['intake', '录入', Inbox], ['goals', '目标', Target], ['stats', '统计', BarChart3], ['settings', '设置', Settings],
] as const
type Page = typeof navigation[number][0]
const offlinePage = import.meta.env.MODE === 'local-offline'

function downloadCopy(state: AppState) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }))
  link.download = '学习计划-' + format(new Date(), 'yyyyMMdd-HHmmss') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function Backups() {
  const { tables } = useApp()
  const [items, setItems] = useState<TableHistory[]>()
  const [error, setError] = useState('')
  async function show() {
    setError('')
    try { setItems(await tableHistory()) } catch (e) { setError(String(e)) }
  }
  function restore(item: TableHistory) {
    if (!window.confirm(`恢复到 ${new Date(item.createdAt).toLocaleString()} 的完整计划（${item.taskCount} 项任务）？\n之后的打卡、学习记录和改期也会一并回退。当前表格会先备份。`)) return
    setItems(undefined)
    void tables.sync('restore', item.id)
  }
  return <>
    <button className="secondary-button" onClick={show} disabled={!!tables.dirty || tables.mode === 'saving' || offlinePage}>历史备份</button>
    {error && <span role="alert">{error}</span>}
    <Modal open={!!items} title="恢复完整计划" onClose={() => setItems(undefined)}>
      {items?.length ? items.map(item => <div className="lp-backup" key={item.id}>
        <div><strong>{new Date(item.createdAt).toLocaleString()}</strong>
          <small>{item.taskCount} 项任务 · {item.reason}</small></div>
        <button className="secondary-button" onClick={() => restore(item)}>恢复此版</button>
      </div>) : <p>没有可用的历史备份。</p>}
    </Modal>
  </>
}

function ConnectionNotice() {
  const { tables, state, ready } = useApp()
  if (tables.mode === 'synced' || tables.mode === 'saving' || tables.mode === 'loading') return null
  const offline = tables.mode === 'offline'
  function reload() {
    if (tables.dirty && !window.confirm('重新读取会放弃未同步的本机修改。请先下载副本以便找回这些记录。继续吗？')) return
    void tables.sync('reload')
  }
  return <section role="alert" className="lp-notice">
    <div><strong>{offline ? '离线模式' : tables.mode === 'conflict' ? '表格有其他修改，已暂停写入' : '本地表格未连接'}</strong>
      <p>{offline && ready
        ? tables.dirty ? '修改已保存在浏览器中。连接后将先检查表格版本。' : '正在使用本机副本，可以继续记录。'
        : tables.message}</p></div>
    {ready && <button className="secondary-button" onClick={() => downloadCopy(state)}>下载本机副本</button>}
    {offline || tables.mode === 'locked' ? <button className="primary-button" onClick={() => location.reload()}>重新连接</button> : <>
      {tables.dirty && <button className="secondary-button" onClick={() => void tables.sync()}>重试保存</button>}
      {!tables.dirty && <Backups />}
      <button className="primary-button" onClick={reload}>重新读取表格</button>
    </>}
  </section>
}

function LocalSettings() {
  const { state, tables, updateSettings } = useApp()
  const [name, setName] = useState(state.settings.planName)
  useEffect(() => setName(state.settings.planName), [state.settings.planName])
  return <div className="lp-settings">
    <section><h2>本地表格</h2><p>{tables.directory}</p>
      <p>直接修改 CSV 并保存，打开应用后会自动读取。没有计划日期的任务列在「待安排」。</p>
      <div className="lp-actions"><Backups /><button className="secondary-button" onClick={() => downloadCopy(state)}><Download size={16}/>下载完整副本</button></div>
    </section>
    <section><h2>显示</h2><div className="lp-actions">
      <label className="field"><span>计划名称</span><input value={name} onChange={e => setName(e.target.value)} /></label>
      <button className="secondary-button" disabled={!name.trim() || name.trim() === state.settings.planName} onClick={() => updateSettings({ planName: name.trim() })}>保存名称</button>
      <label className="field"><span>颜色模式</span><select value={state.settings.theme} onChange={e => updateSettings({ theme: e.target.value as AppState['settings']['theme'] })}>
        <option value="system">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option>
      </select></label>
    </div></section>
  </div>
}

function RecordDialog({ item, close }: { item: Assignment; close: () => void }) {
  const { commit } = useApp()
  const [minutes, setMinutes] = useState('')
  const [progress, setProgress] = useState(String(item.progress || 50))
  const [date, setDate] = useState(item.scheduledDate && item.scheduledDate < todayISO() ? item.scheduledDate : todayISO())
  const valid = !!date && date <= todayISO() && Number.isSafeInteger(+minutes) && +minutes >= 0
  const partial = Number.isInteger(+progress) && +progress > 0 && +progress < 100
  function save(mode: 'time' | 'partial' | 'done') {
    commit(draft => {
      const task = draft.assignments.find(a => a.id === item.id)!
      const now = new Date().toISOString()
      task.updatedAt = now
      if (+minutes > 0) {
        task.timeEntries.push({ id: uid('time'), source: 'manual', date, createdAt: now, minutes: +minutes })
        task.actualMinutes += +minutes
      } else if (mode === 'done' && !task.actualMinutes) addInferredCompletionEntry(task, date, now)
      if (mode === 'time') return
      task.status = mode
      task.progress = mode === 'done' ? 100 : +progress
      task.remainingMinutes = Math.round(task.estimatedMinutes * (1 - task.progress / 100))
      task.completedAt = mode === 'done' ? timestampForDate(date) : undefined
      appendStatusEvent(task, task.status, task.progress, date, mode === 'done' ? 'completion' : 'partial', now)
    })
    close()
  }
  return <Modal open title="记录学习" onClose={close}>
    <h3>{item.title}</h3>
    <div className="form-stack">
      <label className="field"><span>学习日期</span><input type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} /></label>
      <label className="field"><span>本次用时（分钟）</span><input type="number" min="0" placeholder="不填则不增加实际用时" value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
      <label className="field"><span>部分完成时的累计进度（%）</span><input type="number" min="1" max="99" value={progress} onChange={e => setProgress(e.target.value)} /></label>
    </div>
    <div className="modal-actions">
      <button className="secondary-button" disabled={!valid || !+minutes} onClick={() => save('time')}>仅记时间</button>
      <button className="secondary-button" disabled={!valid || !partial} onClick={() => save('partial')}>保存进度</button>
      <button className="primary-button" disabled={!valid} onClick={() => save('done')}>标记完成</button>
    </div>
  </Modal>
}

function StudyNotes({ notes }: { notes: string }) {
  return <details className="lp-notes">
    <summary>{notes.split('\n')[0]}</summary>
    <div>{notes.split(/(https?:\/\/[^\s<>"，。]+)/gi).map((part, i) => i % 2
      ? <a href={part} target="_blank" rel="noreferrer" key={i}>{part}</a> : part)}</div>
  </details>
}

function Hints({ state, task, group }: { state: AppState; task: Assignment; group?: TaskGroup }) {
  const deadlines = [task.deadline, group?.deadline, ...relevantGoalsForAssignment(state, task)
    .filter(goal => goal.status === 'active').map(goal => goal.latestDate)].filter((d): d is string => !!d).sort()
  const deadline = deadlines[0]
  const tasks = state.assignments.filter(t => task.prerequisiteTaskIds?.includes(t.id) && t.status !== 'done')
  const groups = state.taskGroups.filter(g => group?.prerequisiteGroupIds?.includes(g.id) && g.status !== 'completed' && g.status !== 'archived')
  const pending = [...tasks, ...groups].map(t => t.title)
  return <>
    {deadline && <span className={deadline < (task.scheduledDate || todayISO()) || deadline < todayISO() ? 'lp-late' : ''}>{fmtDate(deadline, 'yyyy年M月d日')} 截止</span>}
    {!!pending.length && <span className="lp-late">前置未完成：{pending.join('、')}</span>}
  </>
}

type AgendaProps = {
  tasks: Assignment[]; date: string; setDate: (date: string) => void
  open: (edit: LocalEdit) => void; onTimer: (id: string) => void
}

function Agenda({ tasks, date, setDate, open, onTimer }: AgendaProps) {
  const { state, reopenAssignment } = useApp()
  const [record, setRecord] = useState<Assignment>()
  const [filter, setFilter] = useState<'day' | 'waiting' | 'late'>('day')
  const groups = useMemo(() => new Map(state.taskGroups.map(g => [g.id, g])), [state.taskGroups])
  const actual = useMemo(() => {
    const view = statisticsView(state)
    return aggregateDaily(view.assignments, new Map(view.taskGroups.map(g => [g.id, g])), state.settings.countWordsTime, date, date)[0].actual
  }, [state, date])
  const day = tasks.filter(t => t.scheduledDate === date)
  const waiting = tasks.filter(t => !t.scheduledDate && t.status !== 'done')
  const late = tasks.filter(t => t.scheduledDate && t.scheduledDate < todayISO() && t.status !== 'done')
  const rows = filter === 'day' ? day : filter === 'waiting' ? waiting : late
  const completed = day.filter(t => t.status === 'done').length
  const planned = day.reduce((n, t) => n + t.estimatedMinutes, 0)
  function change(d: string) { if (d) { setDate(d); setFilter('day') } }

  return <>
    <section className="lp-overview">
      <div className="lp-actions">
        <button className="icon-button" aria-label="前一天" onClick={() => change(shiftDate(date, -1))}><ChevronLeft size={18}/></button>
        <label className="lp-date">{fmtDate(date)} {fmtWeekday(date)}<input aria-label="选择日期" type="date" value={date} onChange={e => change(e.target.value)} onClick={e => e.currentTarget.showPicker?.()}/></label>
        <button className="icon-button" aria-label="后一天" onClick={() => change(shiftDate(date, 1))}><ChevronRight size={18}/></button>
        {date !== todayISO() && <button className="text-button" onClick={() => change(todayISO())}>回到今天</button>}
      </div>
      <div className="lp-metrics">
        <div><span>已完成</span><strong>{completed} / {day.length}</strong></div>
        <div><span>预计用时</span><strong>{minutesText(planned)}</strong></div>
        <div><span>实际学习</span><strong>{minutesText(actual)}</strong></div>
      </div>
    </section>
    <div className="lp-tabs">
      {([['day', date === todayISO() ? '今日任务' : '当日任务', day.length], ['waiting', '待安排', waiting.length], ['late', '往日未完成', late.length]] as const).map(([id, label, count]) =>
        <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label} <span>{count}</span></button>)}
    </div>
    <div className="lp-agenda">{rows.length ? rows.map(task => {
      const group = groups.get(task.groupId)
      const done = task.status === 'done'
      const active = state.timer.assignmentId === task.id
      const subject = group?.subject || task.subject || '其他'
      const edit = () => open({ kind: 'task', id: task.id })
      return <article key={task.id} data-assignment-id={task.id} className={done ? 'lp-done' : ''}>
        <button className="lp-check" aria-label={(done ? '重新打开：' : '打卡：') + task.title} title={done ? '重新打开' : '打卡'}
          onClick={() => {
            if (active) onTimer(task.id)
            else if (!done) setRecord(task)
            else if (window.confirm('重新打开此任务？进度将重置，学习记录保留。')) reopenAssignment(task.id)
          }}>{done && <Check size={17}/>}</button>
        <div className="lp-details">
          <div className="lp-task-title"><span className={`subject-pill subject-${subject}`}>{subject}</span><button onClick={edit}>{task.title}</button></div>
          <div className="lp-meta">
            {filter === 'late' && task.scheduledDate && <span>{fmtDate(task.scheduledDate)}</span>}
            {task.progress > 0 && <b>{task.progress}%</b>}
            <span>预计 {minutesText(task.estimatedMinutes)}</span>
            {!!task.actualMinutes && <span>实际 {minutesText(task.actualMinutes)}</span>}
            {!done && <Hints state={state} task={task} group={group}/>}
          </div>
          {task.notes && <StudyNotes notes={task.notes}/>}
        </div>
        <div className="lp-actions">
          {!done && <button className="secondary-button" onClick={() => onTimer(task.id)}><Play size={14}/>{active ? '返回计时' : '开始计时'}</button>}
          <button className="icon-button subtle" onClick={edit} aria-label={'编辑：' + task.title} title="编辑和改期"><Pencil size={16}/></button>
        </div>
      </article>
    }) : <div className="empty-state"><CheckCircle2 size={28}/><h3>{filter === 'late' ? '没有积压任务' : filter === 'waiting' ? '没有待安排任务' : '这一天还没有任务'}</h3>
      {filter !== 'late' && <button className="text-button" onClick={() => open({ kind: 'task', date: filter === 'day' ? date : undefined })}>添加一项任务</button>}
    </div>}</div>
    {record && <RecordDialog item={record} close={() => setRecord(undefined)}/>}
  </>
}

function Month({ tasks, date, setDate, open, showDay }: Omit<AgendaProps, 'onTimer'> & { showDay: (d: string) => void }) {
  const { applyLocalBatch } = useApp()
  const start = startOfMonth(parseISO(date))
  const end = endOfMonth(start)
  const days = dateRange(shiftDate(format(start, 'yyyy-MM-dd'), -(getDay(start) + 6) % 7),
    shiftDate(format(end, 'yyyy-MM-dd'), (7 - getDay(end)) % 7))
  const move = (n: number) => setDate(format(addMonths(start, n), 'yyyy-MM-dd'))
  return <>
    <div className="lp-month-head">
      <h2>{fmtDate(date, 'yyyy年M月')}</h2>
      <div className="lp-actions">
        <button className="icon-button" aria-label="上个月" onClick={() => move(-1)}><ChevronLeft size={16}/></button>
        <button className="secondary-button" onClick={() => setDate(todayISO())}>本月</button>
        <button className="icon-button" aria-label="下个月" onClick={() => move(1)}><ChevronRight size={16}/></button>
      </div>
    </div>
    <section className="lp-month">
      {'一二三四五六日'.split('').map(w => <strong key={w}>周{w}</strong>)}
      {days.map(day => {
        const items = tasks.filter(t => t.scheduledDate === day)
        return <div key={day} className={day === todayISO() ? 'current' : day.slice(0, 7) !== date.slice(0, 7) ? 'outside' : ''}
          onDragOver={e => e.preventDefault()} onDrop={e => {
            e.preventDefault()
            const id = e.dataTransfer.getData('text/assignment-id')
            if (tasks.some(t => t.id === id && t.scheduledDate !== day)) applyLocalBatch({ tasks: [{ id, scheduledDate: day }] })
          }}>
          <button className="lp-day" aria-label={'查看 ' + day} onClick={() => showDay(day)}>
            <b>{Number(day.slice(-2))}</b>{!!items.length && <small>{items.length}项</small>}
          </button>
          {items.slice(0, 4).map(t => <button className={'lp-chip' + (t.status === 'done' ? ' done' : '')} key={t.id}
            title={t.title} onClick={() => open({ kind: 'task', id: t.id })} draggable
            onDragStart={e => e.dataTransfer.setData('text/assignment-id', t.id)}>{t.title}</button>)}
          {items.length > 4 && <button className="lp-more" onClick={() => showDay(day)}>还有 {items.length - 4} 项</button>}
          {!!items.length && <small>{minutesText(items.reduce((n, t) => n + t.estimatedMinutes, 0))}</small>}
        </div>
      })}
    </section>
  </>
}

export function LocalWorkspace() {
  const { state, tables, ready, canUndo, undo, updateSettings, startTimer } = useApp()
  const [page, setPage] = useState<Page>(() => {
    const recovery = sessionStorage.getItem('study-planner:open-recovery') === '1'
    return recovery ? 'settings' : 'today'
  })
  useEffect(() => { sessionStorage.removeItem('study-planner:open-recovery') }, [])
  const [timerOpen, setTimerOpen] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [date, setDate] = useState(todayISO)
  const [editing, open] = useState<LocalEdit>()
  const tasks = useMemo(() => {
    const archived = new Set(state.taskGroups.filter(g => g.status === 'archived' || (g.hidden && !g.hiddenStandalone)).map(g => g.id))
    return state.assignments.filter(t => !archived.has(t.groupId)).sort((a, b) => a.index - b.index)
  }, [state])
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const theme = state.settings.theme === 'system' ? (media.matches ? 'dark' : 'light') : state.settings.theme
      document.documentElement.dataset.theme = theme
      document.documentElement.style.colorScheme = theme
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [state.settings.theme])
  function go(target: Page, d?: string) {
    if (target === 'today') setDate(d || todayISO())
    setMobile(false)
    setPage(target)
    window.scrollTo(0, 0)
  }
  function onTimer(id: string) {
    if (!state.timer.assignmentId) startTimer(id)
    else if (state.timer.assignmentId !== id) window.alert('请先结束当前任务的计时。')
    setTimerOpen(true)
  }
  if (tables.mode === 'loading') return <div className="loading-screen"><div className="spinner"/><p>正在读取本地表格…</p></div>
  if (!ready) return <main className="lp-start"><h1>学习计划</h1><ConnectionNotice/></main>
  if (timerOpen) return <><ConnectionNotice/><FocusTimerPage onExit={() => setTimerOpen(false)}/></>
  const collapsed = state.settings.sidebarCollapsed
  const status = tables.mode === 'synced' ? '表格已同步' : tables.mode === 'saving' ? '正在保存…' : tables.mode === 'offline' ? '离线副本' : '同步暂停'
  return <div className={`app-shell lp-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <aside className={`sidebar ${mobile ? 'sidebar-mobile-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><CheckCircle2 size={22}/></div><div><strong>学习计划</strong><small>{state.settings.planName}</small></div></div>
      <nav>{navigation.map(([id, label, Icon]) => <button key={id} className={page === id ? 'nav-active' : ''} aria-label={label} title={label} onClick={() => go(id)}><Icon size={19}/><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom">
        <div className={'sync-status ' + (tables.mode === 'synced' ? 'online' : '')} role="status" aria-label={status} title={status + ' · ' + (tables.directory ?? '')}><Database size={16}/><span>{status}</span></div>
        <button className="collapse-button" aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'} onClick={() => updateSettings({ sidebarCollapsed: !collapsed })}><ChevronLeft size={18}/><span>收起侧边栏</span></button>
      </div>
    </aside>
    {mobile && <button className="mobile-overlay" aria-label="关闭菜单" onClick={() => setMobile(false)}/>}
    <main className="main-area">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="打开菜单" onClick={() => setMobile(true)}><Menu size={20}/></button>
        <div className="page-heading"><h1>{navigation.find(n => n[0] === page)?.[1]}</h1><span>{fmtDate(todayISO(), 'yyyy年M月d日')}</span></div>
        <div className="lp-actions lp-top">
          {collapsed && <small className="lp-status">{status}</small>}
          {state.timer.assignmentId && <button className="secondary-button" aria-label="返回计时" onClick={() => setTimerOpen(true)}><Clock3 size={16}/><span>返回计时</span></button>}
          {canUndo && <button className="icon-button" aria-label="撤销上一步" title="撤销上一步" onClick={undo}><RotateCcw size={17}/></button>}
          <button className="primary-button" aria-label="新增任务" onClick={() => open({ kind: 'task', date: page === 'today' ? date : undefined })}><Plus size={17}/><span>新增任务</span></button>
        </div>
      </header>
      <div className="page-content">
        <ConnectionNotice/>
        {page === 'today' && <Agenda tasks={tasks} date={date} setDate={setDate} open={open} onTimer={onTimer}/>}
        {page === 'calendar' && <Month tasks={tasks} date={date} setDate={setDate} open={open} showDay={d => go('today', d)}/>}
        {(page === 'tasks' || page === 'goals' || page === 'intake') && <LocalEditor page={page} open={open} onTimer={onTimer}/>}
        {page === 'stats' && <Suspense fallback={<p>正在载入统计…</p>}><StatsPage/></Suspense>}
        {page === 'settings' && <LocalSettings/>}
      </div>
    </main>
    {editing && <LocalEditDialog item={editing} onClose={() => open(undefined)}/>}
  </div>
}
