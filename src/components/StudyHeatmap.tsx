import { useMemo, useState } from 'react'
import { endOfMonth, getDay, parseISO } from 'date-fns'
import { CheckCircle2, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { fmtDate, minutesText, todayISO } from '../lib/date'
import type { DailyRow } from '../lib/stats'
import '../study-heatmap.css'

type Metric = 'minutes' | 'completion'
type Day = Pick<DailyRow, 'date' | 'label' | 'planned' | 'plannedTasks' | 'actual' | 'workloadCompletion'>
type Month = { key: string; days: Day[] }

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const arrows: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function positionTip(button: HTMLButtonElement) {
  button.toggleAttribute('data-tip-below', button.getBoundingClientRect().top < 124)
}

function buildCalendar(rows: Day[]) {
  const months: Month[] = []
  const minutes: number[] = []
  for (const row of rows) {
    const key = row.date.slice(0, 7)
    if (months[months.length - 1]?.key !== key) months.push({ key, days: [] })
    months[months.length - 1].days.push(row)
    if (row.actual > 0) minutes.push(row.actual)
  }
  // 沿用全计划有效学习时长的第 90 百分位，翻月时同一颜色的含义不变。
  minutes.sort((a, b) => a - b)
  const ceiling = minutes[Math.floor(minutes.length * .9)] ?? 0
  return { months, ceiling, capped: minutes[minutes.length - 1] > ceiling }
}

function monthCaption(days: Day[], today: string, metric: Metric) {
  const elapsed = days.filter(day => day.date <= today)
  if (!elapsed.length) {
    const scheduled = days.filter(day => day.plannedTasks > 0).length
    return scheduled ? `已安排 ${scheduled} 天` : '暂无安排'
  }
  if (metric === 'minutes') {
    const active = elapsed.filter(day => day.actual > 0)
    const minutes = active.reduce((sum, day) => sum + day.actual, 0)
    return minutes ? `学习 ${active.length} 天 · ${minutesText(minutes)}` : '暂无学习记录'
  }
  const planned = elapsed.reduce((sum, day) => sum + day.planned, 0)
  if (!planned) return '暂无计划用时'
  const rate = elapsed.reduce((sum, day) => sum + day.workloadCompletion * day.planned, 0) / planned
  return `${elapsed.length < days.length ? '截至今天' : '工作量完成率'} ${Math.round(rate)}%`
}

function HeatMonth({ month, metric, ceiling, today, onSelect }: {
  month: Month; metric: Metric; ceiling: number; today: string; onSelect: (date: string) => void
}) {
  const { key, days } = month
  const first = parseISO(key + '-01')
  const offset = (getDay(first) + 6) % 7
  const start = Number(days[0].date.slice(8))
  const [focusDate, setFocusDate] = useState<string>()
  const tabStop = days.find(day => day.date === focusDate) ?? days.find(day => day.date === today) ?? days[0]
  const title = fmtDate(key + '-01', 'yyyy年M月')

  return <div className="heat-month" role="group" aria-label={title}>
    <div className="heat-month-heading">
      <h4>{title}</h4>
      <span>{monthCaption(days, today, metric)}</span>
    </div>
    <div className="stats-heatmap">
      {weekdays.map(label => <span key={label} className="heat-weekday" aria-hidden="true">{label}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={'pad' + i} aria-hidden="true" />)}
      {Array.from({ length: endOfMonth(first).getDate() }, (_, i) => {
        const dateNumber = i + 1
        const index = dateNumber - start
        const day = days[index]
        if (!day) return <span key={dateNumber} className="heat-outside" aria-hidden="true">{dateNumber}</span>

        const ratio = metric === 'minutes' ? day.actual / (ceiling || 1) : day.workloadCompletion / 100
        const level = ratio <= 0 ? 0 : Math.min(5, Math.floor(ratio * 4) + 1)
        const current = day.date === today
        const future = day.date > today && !day.actual && !day.workloadCompletion
        const planned = day.plannedTasks > 0
        const planText = planned ? `计划 ${day.plannedTasks} 项 · ${minutesText(day.planned)}` : '无计划任务'
        const actualText = `实际学习 ${minutesText(day.actual)}`
        const completionText = day.planned ? `工作量完成率 ${Math.round(day.workloadCompletion)}%` : ''
        const values = future ? [planText] : metric === 'minutes'
          ? [actualText, planText, completionText] : [completionText, planText, actualText]
        const lines = values.filter(Boolean)
        return <button
          key={day.date} type="button" className="heat-day"
          data-level={level} data-future={future || undefined} data-planned={planned || undefined}
          aria-current={current ? 'date' : undefined}
          aria-label={[`${key.slice(0, 4)}年${day.label}`, ...lines].join('，')}
          tabIndex={day === tabStop ? 0 : -1}
          onMouseEnter={event => positionTip(event.currentTarget)}
          onFocus={event => { positionTip(event.currentTarget); setFocusDate(day.date) }}
          onKeyDown={event => {
            const step = arrows[event.key]
            if (!step) return
            event.preventDefault()
            const cells = event.currentTarget.parentElement?.querySelectorAll('button')
            cells?.[index + step]?.focus()
          }}
          onClick={() => onSelect(day.date)}
        >
          {dateNumber}
          <span className="heat-tooltip" aria-hidden="true">
            <strong>{current ? '今天 · ' : ''}{day.label}</strong>
            {lines.map(line => <span key={line}>{line}</span>)}
          </span>
        </button>
      })}
    </div>
  </div>
}

export function StudyHeatmap({ rows, onSelect }: { rows: Day[]; onSelect: (date: string) => void }) {
  const [metric, setMetric] = useState<Metric>('minutes')
  const [monthKey, setMonthKey] = useState<string>()
  const { months, ceiling, capped } = useMemo(() => buildCalendar(rows), [rows])
  if (!rows.length) return null
  const today = todayISO()
  const todayMonth = today.slice(0, 7)
  const last = Math.max(0, months.length - 2)
  const here = months.findIndex(month => month.key === todayMonth)
  const home = todayMonth > months[months.length - 1].key ? last : Math.max(0, here - 1)
  const requested = months.findIndex(month => month.key === monthKey)
  const start = requested < 0 ? home : Math.min(last, requested)
  const time = metric === 'minutes'
  const endLabel = time ? `${capped ? '≥ ' : ''}${minutesText(ceiling)}` : '100%'

  return <section className="stats-panel study-heatmap" data-metric={metric}>
    <header>
      <div>
        <h3>学习热力图</h3>
        <p>计划周期 · {fmtDate(rows[0].date, 'yyyy.MM.dd')} – {fmtDate(rows[rows.length - 1].date, 'yyyy.MM.dd')}</p>
      </div>
      <div className="stats-panel-actions">
        {last > 0 && <div className="heat-pager">
          <button type="button" aria-label="上一个月" disabled={start === 0} onClick={() => setMonthKey(months[start - 1].key)}><ChevronLeft size={17}/></button>
          {rows[0].date <= today && rows[rows.length - 1].date >= today &&
            <button type="button" onClick={() => setMonthKey(undefined)}>今天</button>}
          <button type="button" aria-label="下一个月" disabled={start === last} onClick={() => setMonthKey(months[start + 1].key)}><ChevronRight size={17}/></button>
        </div>}
        <div className="stats-segmented" role="group" aria-label="热力图指标">
          <button type="button" className={time ? 'active' : ''} aria-pressed={time} onClick={() => setMetric('minutes')}><Clock3 size={15}/>学习时间</button>
          <button type="button" className={time ? '' : 'active'} aria-pressed={!time} onClick={() => setMetric('completion')}><CheckCircle2 size={15}/>完成率</button>
        </div>
      </div>
    </header>
    <div className="heat-months" aria-live="polite">
      {months.slice(start, start + 2).map(month =>
        <HeatMonth key={month.key} month={month} today={today} metric={metric} ceiling={ceiling} onSelect={onSelect}/>)}
    </div>
    <footer className="heat-legend">
      <div><span className="heat-today-key" aria-hidden="true"/>今天<span className="heat-planned-key" aria-hidden="true"/>有计划</div>
      <div>
        <span>{time ? '实际学习时间' : '工作量完成率'}</span>
        {time && !ceiling ? '暂无学习记录' : <>
          {time ? '0 分钟' : '0%'}
          <span className="heat-scale" aria-hidden="true">{[0,1,2,3,4,5].map(level => <i key={level} data-level={level}/>)}</span>
          {endLabel}
        </>}
      </div>
    </footer>
  </section>
}
