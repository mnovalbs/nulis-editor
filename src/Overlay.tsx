import { X } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'

interface OverlayProps {
  label: string
  closeLabel: string
  onClose: () => void
  children: ReactNode
}

/** Moves focus into a panel: to the marked control, or else to the first one. */
function focusInside(root: HTMLElement) {
  const target = root.querySelector<HTMLElement>('[data-autofocus]') ?? root.querySelector<HTMLElement>('input, button')
  target?.focus({ preventScroll: true })
}

/** A panel under the toolbar button that opened it. */
export function Popover({ label, onClose, children }: OverlayProps) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  // Slides back inside when the button sits near the right edge.
  useLayoutEffect(() => {
    const panel = ref.current!
    const edge = panel.closest('.nulis')!.getBoundingClientRect().right - 8
    const overflow = panel.getBoundingClientRect().right - edge
    if (overflow > 0) panel.style.marginInlineStart = `${-overflow}px`
    focusInside(panel)
  }, [])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      // The button that opened the panel closes it by itself.
      if (!ref.current?.parentElement?.contains(event.target as Node)) close.current()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  return (
    <div ref={ref} className="nulis-popover" role="dialog" aria-label={label}>
      {children}
    </div>
  )
}

/** The same panel on a phone: a sheet from the bottom of the screen. */
export function Sheet({ label, closeLabel, onClose, children }: OverlayProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) {
      // showModal keeps focus inside and puts the sheet above everything on the page.
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
    focusInside(dialog)
    return () => {
      if (typeof dialog.close === 'function') dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="nulis-sheet"
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // Only a click on the backdrop has the dialog itself as its target.
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="nulis-sheet-inner">
        <div className="nulis-sheet-head">
          <span className="nulis-sheet-title">{label}</span>
          <button type="button" className="nulis-button" aria-label={closeLabel} onClick={onClose}>
            <X size={22} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

/**
 * Enter submits the panel. It is not a real form, because the editor is usually
 * inside one already and forms cannot be nested.
 */
export function submitOnEnter(submit: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    submit()
  }
}
