import { useRef, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { defaultDisplay, fonts, loadDisplay, saveDisplay, textSteps, zoomSteps, type Display } from '../lib/display'

export function DisplaySettings({ children }: { children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState(loadDisplay)
  const [saved, setSaved] = useState(true)
  function update(patch: Partial<Display>) {
    const next = { ...value, ...patch }
    setValue(next)
    setSaved(saveDisplay(next))
    panel.current?.scrollIntoView({ block: 'nearest' })
  }

  return <div className="display-settings" ref={panel}>
    <div className="form-grid">
      {children}
      <label className="field"><span>字体</span>
        <select value={value.font} onChange={e => update({ font: e.target.value })}>
          {fonts.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </label>
      <label className="field"><span>界面缩放</span>
        <select value={value.zoom} onChange={e => update({ zoom: Number(e.target.value) })}>
          {zoomSteps.map(n => <option key={n} value={n}>{n}%</option>)}
        </select>
      </label>
      <label className="field"><span>文字大小</span>
        <select value={value.text} onChange={e => update({ text: Number(e.target.value) })}>
          {textSteps.map(n => <option key={n} value={n}>{n}%</option>)}
        </select>
      </label>
    </div>
    <div className="display-sample">
      <span>序进XUJIN · Aa 123</span>
      <button type="button" className="text-button" onClick={() => update(defaultDisplay)}>
        <RotateCcw size={14}/>重置缩放和字体
      </button>
    </div>
    {!saved && <p role="status">无法保存到本机，本次调整仅在当前窗口生效。</p>}
  </div>
}
