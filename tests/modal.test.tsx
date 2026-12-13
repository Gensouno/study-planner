// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Drawer } from '../src/components/Drawer'
import { Modal } from '../src/components/Modal'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  document.body.style.overflow = ''
  document.documentElement.style.overflow = ''
})

describe('Centered dialogs', () => {
  it('closes only on a complete outside click, not an inside click or a drag across the edge', () => {
    const close = vi.fn()
    const behind = vi.fn()
    render(<div onClick={behind}><Modal open title="详情" onClose={close}><input /></Modal></div>)
    const input = screen.getByRole('textbox')
    const backdrop = screen.getByRole('dialog').parentElement!
    fireEvent.click(input)
    fireEvent.click(screen.getByRole('dialog'))
    behind.mockClear()
    fireEvent.pointerDown(input)
    fireEvent.pointerUp(backdrop)
    fireEvent.click(backdrop)
    fireEvent.pointerDown(backdrop)
    fireEvent.pointerUp(input)
    fireEvent.click(backdrop)
    expect(close).not.toHaveBeenCalled()
    fireEvent.pointerDown(backdrop)
    fireEvent.pointerUp(backdrop)
    expect(close).not.toHaveBeenCalled()
    fireEvent.click(backdrop)
    expect(close).toHaveBeenCalledTimes(1)
    expect(behind).not.toHaveBeenCalled()
  })

  it('centers even legacy drawer calls and keeps the underlying preview open', () => {
    const closePreview = vi.fn()
    const closeDay = vi.fn()
    render(<>
      <Modal open title="预览" onClose={closePreview}>外层</Modal>
      <Drawer open wide title="详细调整" subtitle="仅预览" onClose={closeDay}>内层</Drawer>
    </>)
    const detail = screen.getByRole('dialog', { name: '详细调整' })
    expect(detail.classList.contains('modal-card')).toBe(true)
    expect(detail.querySelector('.modal-subtitle')?.textContent).toBe('仅预览')
    fireEvent.click(detail.parentElement!)
    expect(closeDay).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(closeDay).toHaveBeenCalledTimes(2)
    expect(closePreview).not.toHaveBeenCalled()
  })
})

describe('Modal viewport portal', () => {
  it('renders the modal at document.body so transformed page ancestors cannot trap fixed positioning', () => {
    const host = document.createElement('div')
    host.style.transform = 'translateY(1px)'
    document.body.appendChild(host)
    const view = render(<Modal open title="测试弹窗" onClose={() => undefined} mobileFullscreen><div>正文</div><div className="modal-actions"><button>底部动作</button></div></Modal>, { container: host })
    const dialog = screen.getByRole('dialog')
    expect(dialog.parentElement).toBe(document.body.querySelector('.modal-backdrop'))
    expect(document.body.querySelector('.modal-footer')).not.toBeNull()
    view.unmount()
    host.remove()
  })

  it('mobile fullscreen opens at the viewport origin and restores the previous page position on close', async () => {
    const originalInnerWidth = window.innerWidth
    const originalScrollX = window.scrollX
    const originalScrollY = window.scrollY
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    Object.defineProperty(window, 'scrollX', { configurable: true, value: 0 })
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 1240 })
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    document.body.style.overflow = 'auto'
    document.documentElement.style.overflow = 'scroll'

    const view = render(<Modal open title="覆盖当前计划前预览" onClose={() => undefined} mobileFullscreen><div>从云端恢复当前计划</div></Modal>)

    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 0))
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(screen.getByRole('dialog').querySelector('.modal-body')?.scrollTop).toBe(0)

    view.rerender(<Modal open={false} title="覆盖当前计划前预览" onClose={() => undefined} mobileFullscreen><div>从云端恢复当前计划</div></Modal>)

    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 1240))
    expect(document.body.style.overflow).toBe('auto')
    expect(document.documentElement.style.overflow).toBe('scroll')

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth })
    Object.defineProperty(window, 'scrollX', { configurable: true, value: originalScrollX })
    Object.defineProperty(window, 'scrollY', { configurable: true, value: originalScrollY })
  })
})
