import { RotateCcw } from 'lucide-react'
import { brandLayouts, brandSizes, defaultBrandAppearance, type BrandAppearance } from '../lib/brand-appearance'
import { SidebarBrand } from './SidebarBrand'

const parts = [
  { label: '图标', size: 'iconSize', show: 'showIcon' },
  { label: '应用名称', size: 'appNameSize', show: 'showAppName' },
  { label: '计划名称', size: 'planNameSize', show: 'showPlanName' },
] as const

export function SidebarAppearanceSettings({ value, planName, saved, onChange }: {
  value: BrandAppearance
  planName: string
  saved: boolean
  onChange: (value: BrandAppearance) => void
}) {
  const empty = !value.showIcon && !value.showAppName && !value.showPlanName
  return <section className="sidebar-appearance-settings" aria-label="侧栏布局">
    <div className="appearance-heading">
      <h3>侧栏布局</h3>
      <button type="button" className="text-button" onClick={() => onChange(defaultBrandAppearance)}>
        <RotateCcw size={14}/>恢复默认布局
      </button>
    </div>
    <div className="sidebar-brand-preview" aria-label="侧栏预览">
      {empty ? <small>侧栏名称区已隐藏</small> : <SidebarBrand value={value} planName={planName}/>}
    </div>
    <div className="form-grid">
      <label className="field"><span>图标位置</span>
        <select value={value.layout} onChange={event => onChange({ ...value, layout: event.target.value as BrandAppearance['layout'] })}>
          {brandLayouts.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="field"><span>文字顺序</span>
        <select value={value.planFirst ? 'plan' : 'app'} onChange={event => onChange({ ...value, planFirst: event.target.value === 'plan' })}>
          <option value="app">应用名称在上</option>
          <option value="plan">计划名称在上</option>
        </select>
      </label>
    </div>
    <div className="sidebar-brand-options">
      {parts.map(part => <div className="sidebar-brand-option" key={part.size}>
        <label><input type="checkbox" checked={value[part.show]} onChange={event => onChange({ ...value, [part.show]: event.target.checked })}/>{part.label}</label>
        <select aria-label={part.label + '大小'} value={value[part.size]} disabled={!value[part.show]}
          onChange={event => onChange({ ...value, [part.size]: event.target.value as BrandAppearance['iconSize'] })}>
          {brandSizes.map(size => <option key={size.id} value={size.id}>{size.label}</option>)}
        </select>
      </div>)}
    </div>
    {!saved && <p role="status">无法保存到本机，本次调整仅在当前窗口生效。</p>}
  </section>
}
