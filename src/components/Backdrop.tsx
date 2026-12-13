import { useRef, type ReactNode } from 'react'

export function Backdrop({ className, onClose, children }: {
  className: string
  onClose: () => void
  children: ReactNode
}) {
  // 拖选文字时从窗口内按下、在外面松开，浏览器也可能把 click 发给背景。
  const startedOutside = useRef(true)
  return <div
    className={className}
    role="presentation"
    onPointerDownCapture={event => { startedOutside.current = event.target === event.currentTarget }}
    onPointerUpCapture={event => { if (event.target !== event.currentTarget) startedOutside.current = false }}
    onClick={event => {
      if (event.target !== event.currentTarget) return
      event.stopPropagation()
      if (event.button === 0 && startedOutside.current) onClose()
    }}
  >
    {children}
  </div>
}
