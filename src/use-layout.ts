import { type RefObject, useEffect, useState } from 'react'

const NARROW = 600

/**
 * Watches the space the editor gets.
 * - `compact`: too narrow for the toolbar, so the phone toolbar takes over.
 * - `sheets`: the screen is phone sized, so panels open as sheets.
 */
export function useLayout(root: RefObject<HTMLElement | null>, needed: number) {
  const [width, setWidth] = useState(0)
  const [smallScreen, setSmallScreen] = useState(false)

  useEffect(() => {
    const element = root.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      setWidth(element.clientWidth)
      // Dividers would dangle at the end of a line once the toolbar wraps.
      const toolbar = element.querySelector<HTMLElement>('.nulis-toolbar')
      const first = toolbar?.firstElementChild as HTMLElement | null | undefined
      const last = toolbar?.lastElementChild as HTMLElement | null | undefined
      toolbar?.toggleAttribute('data-wrapped', !!first && !!last && last.offsetTop > first.offsetTop + first.offsetHeight / 2)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [root])

  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const query = matchMedia('(max-width: 640px)')
    const update = () => setSmallScreen(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  const compact = width > 0 && width < NARROW && needed > width
  return { compact, sheets: compact || smallScreen }
}

/**
 * Phone keyboards cover the bottom of the page without resizing it. This keeps
 * their height in a CSS variable, so the toolbar and sheets can sit above them.
 */
export function useKeyboardInset(root: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const viewport = typeof window === 'undefined' ? null : window.visualViewport
    const element = root.current
    if (!active || !viewport || !element) return
    const update = () => {
      // Pinch zoom also shrinks the visual viewport, and is not a keyboard.
      const hidden = viewport.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      element.style.setProperty('--nulis-keyboard', `${Math.round(hidden)}px`)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      element.style.removeProperty('--nulis-keyboard')
    }
  }, [root, active])
}
