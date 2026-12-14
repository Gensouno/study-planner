import { desktop } from '../platform/desktop'

// Device preferences never enter plan history, exports or cloud sync.
const key = 'study-planner:display:v1'
export const zoomSteps = [80, 90, 100, 110, 120, 125]
export const textSteps = [90, 100, 110, 120, 130]
export const fonts = [
  { id: 'default', name: '默认字体', family: '' },
  { id: 'system', name: '系统字体', family: 'system-ui, sans-serif' },
  { id: 'pingfang', name: '苹方', family: '"PingFang SC", "Microsoft YaHei", sans-serif' },
  { id: 'song', name: '宋体', family: '"Songti SC", STSong, SimSun, serif' },
  { id: 'kai', name: '楷体', family: '"Kaiti SC", STKaiti, KaiTi, cursive' },
]
export const defaultDisplay = { zoom: desktop ? 90 : 100, text: 100, font: 'default' }
export type Display = typeof defaultDisplay

export function loadDisplay(): Display {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}')
    return {
      zoom: zoomSteps.includes(value.zoom) ? value.zoom : defaultDisplay.zoom,
      text: textSteps.includes(value.text) ? value.text : 100,
      font: fonts.some(f => f.id === value.font) ? value.font : 'default',
    }
  } catch {
    return defaultDisplay
  }
}

export function applyDisplay(value: Display) {
  const root = document.documentElement
  root.style.setProperty('--ui-zoom', String(value.zoom / 100))
  root.style.fontSize = value.text + '%'
  root.style.fontFamily = fonts.find(f => f.id === value.font)?.family ?? ''
}

export function saveDisplay(value: Display) {
  applyDisplay(value)
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
