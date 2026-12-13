import { desktop } from './desktop'

// Preserve browser downloads. Only the desktop build can reach native IPC.
export async function saveDocument(name: string, blob: Blob): Promise<boolean> {
  if (desktop) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      return await invoke<boolean>('save_document', new Uint8Array(await blob.arrayBuffer()), {
        headers: { 'x-planner-name': encodeURIComponent(name) },
      })
    } catch (error) {
      window.alert('保存失败：' + String(error))
      return false
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  return true
}

// WKWebView opens the system print panel asynchronously. Keep only the latest
// report in a print-only shadow root, isolated from the planner's styles.
export async function printDesktop(html?: string) {
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    document.getElementById('desktop-report')?.remove()
    if (html) {
      const report = new DOMParser().parseFromString(html, 'text/html')
      const host = document.createElement('div')
      host.id = 'desktop-report'
      const root = host.attachShadow({ mode: 'open' })
      root.append(...report.querySelectorAll('head style'), report.body)
      document.body.appendChild(host)
    }
    await invoke('print_report')
  } catch (error) {
    window.alert('无法打印：' + String(error))
  }
}
