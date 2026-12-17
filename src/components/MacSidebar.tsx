import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { PanelLeft } from 'lucide-react'

const key = 'study-planner:mac-sidebar:v1'
const minWidth = 184
const initial = { width: minWidth, collapsed: false }
const maxWidth = 328
const clampWidth = (width: number) => Math.round(Math.min(maxWidth, Math.max(minWidth, width)))

function readSidebar() {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}')
    return {
      width: Number.isFinite(value.width) ? clampWidth(value.width) : initial.width,
      collapsed: value.collapsed === true,
    }
  } catch {
    return initial
  }
}

export function useMacSidebar() {
  const [value, setValue] = useState(readSidebar)
  function save(next: typeof initial) {
    setValue(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Keep the layout for this session. */ }
  }
  return {
    ...value,
    style: { '--mac-sidebar-width': value.width + 'px' } as CSSProperties,
    toggle: () => save({ ...value, collapsed: !value.collapsed }),
    resize: (width: number) => save({ ...value, width }),
  }
}

export function MacSidebarToggle({ collapsed, restricted, onToggle }: {
  collapsed: boolean; restricted: boolean; onToggle: () => void
}) {
  const label = collapsed ? '展开侧边栏' : '收起侧边栏'
  return <button type="button" className="mac-sidebar-toggle" aria-controls="planner-sidebar" aria-expanded={!collapsed}
    aria-disabled={restricted || undefined} aria-label={label} title={restricted ? '教程中保持当前布局' : label} onClick={onToggle}>
    <PanelLeft size={17} aria-hidden="true"/>
  </button>
}

export function MacSidebarResize({ width, onResize }: { width: number; onResize: (width: number) => void }) {
  const drag = useRef<{ startX: number; scale: number; root: HTMLElement; width: number }>()
  const [preview, setPreview] = useState<number>()
  function begin(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    const handle = event.currentTarget
    const root = handle.closest<HTMLElement>('.mac-shell')!
    const scale = root.getBoundingClientRect().width / root.offsetWidth
    event.preventDefault()
    handle.focus({ preventScroll: true })
    handle.setPointerCapture(event.pointerId)
    drag.current = { startX: event.clientX, scale, root, width }
    root.dataset.sidebarResizing = ''
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current) return
    current.width = clampWidth(width + (event.clientX - current.startX) / current.scale)
    current.root.style.setProperty('--mac-sidebar-width', current.width + 'px')
    setPreview(current.width)
  }
  function end() {
    const current = drag.current
    if (!current) return
    drag.current = undefined
    delete current.root.dataset.sidebarResizing
    setPreview(undefined)
    onResize(current.width)
  }
  return <div className="mac-sidebar-resize" role="separator" tabIndex={0} aria-label="调整侧边栏宽度"
    aria-controls="planner-sidebar" aria-orientation="vertical" aria-valuemin={minWidth}
    aria-valuemax={maxWidth} aria-valuenow={preview ?? width} aria-description="方向键调整宽度，双击恢复默认"
    onPointerDown={begin} onPointerMove={move} onPointerUp={end} onLostPointerCapture={end}
    onDoubleClick={() => onResize(initial.width)}
    onKeyDown={e => {
      const next = { ArrowLeft: width - 12, ArrowRight: width + 12, Home: minWidth, End: maxWidth }[e.key]
      if (next === undefined) return
      e.preventDefault()
      onResize(clampWidth(next))
    }}
  />
}

export function MacDragStrip() {
  return <div className="mac-utility-drag" aria-hidden="true" data-tauri-drag-region/>
}
