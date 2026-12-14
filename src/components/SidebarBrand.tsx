import { APP_NAME } from '../lib/constants'
import type { BrandAppearance } from '../lib/brand-appearance'

export function SidebarBrand({ value, planName }: { value: BrandAppearance; planName: string }) {
  if (!value.showIcon && !value.showAppName && !value.showPlanName) return null
  const title = value.showAppName && <strong data-size={value.appNameSize} title={APP_NAME}>{APP_NAME}</strong>
  const plan = value.showPlanName && <small data-size={value.planNameSize} title={planName}>{planName}</small>

  return <div className="brand brand-xujin" data-layout={value.layout} data-icon={value.showIcon}>
    {value.showIcon && <div className="brand-mark brand-mark-xujin" data-size={value.iconSize}>
      <img src={import.meta.env.BASE_URL + 'pwa-192x192.png'} alt="" width={64} height={64}/>
    </div>}
    <div className="brand-copy" hidden={!value.showAppName && !value.showPlanName}>
      {value.planFirst ? <>{plan}{title}</> : <>{title}{plan}</>}
    </div>
  </div>
}
