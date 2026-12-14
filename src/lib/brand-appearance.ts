// Sidebar appearance stays on this device, independent of plan data and display zoom.
const storageKey = 'study-planner:sidebar-brand:v1'

export const brandLayouts = [
  { id: 'left', label: '图标在左' },
  { id: 'right', label: '图标在右' },
  { id: 'stacked', label: '图标在上' },
] as const

export const brandSizes = [
  { id: 'small', label: '较小' },
  { id: 'regular', label: '默认' },
  { id: 'large', label: '较大' },
] as const

export type BrandAppearance = {
  layout: (typeof brandLayouts)[number]['id']
  planFirst: boolean
  iconSize: (typeof brandSizes)[number]['id']
  appNameSize: (typeof brandSizes)[number]['id']
  planNameSize: (typeof brandSizes)[number]['id']
  showIcon: boolean
  showAppName: boolean
  showPlanName: boolean
}

export const defaultBrandAppearance: BrandAppearance = {
  layout: 'stacked',
  planFirst: false,
  iconSize: 'regular',
  appNameSize: 'regular',
  planNameSize: 'regular',
  showIcon: true,
  showAppName: true,
  showPlanName: true,
}

export function loadBrandAppearance(): BrandAppearance {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {}
    const size = (id: unknown) => brandSizes.find(item => item.id === id)?.id ?? 'regular'
    return {
      layout: brandLayouts.find(item => item.id === value.layout)?.id ?? defaultBrandAppearance.layout,
      planFirst: value.planFirst === true,
      iconSize: size(value.iconSize),
      appNameSize: size(value.appNameSize),
      planNameSize: size(value.planNameSize),
      showIcon: value.showIcon !== false,
      showAppName: value.showAppName !== false,
      showPlanName: value.showPlanName !== false,
    }
  } catch {
    return defaultBrandAppearance
  }
}

export function saveBrandAppearance(value: BrandAppearance): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
