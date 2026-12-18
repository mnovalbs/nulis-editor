import type { Editor } from '@tiptap/core'
import { ChevronDown, CodeXml, Plus } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react'
import {
  builtIns,
  type ButtonItem,
  COMMANDS,
  customButtons,
  entryName,
  formatShortcut,
  ICONS,
  isPanelItem,
  type Panel,
  SHORTCUTS,
  type ToolbarButton,
  type ToolbarEntry,
  type ToolbarItem,
  useActionState,
  useCustomState,
} from './actions.js'
import type { Labels } from './labels.js'
import { blockLabel, CustomIcon, FORMAT_ITEMS, INSERT_ITEMS } from './panels.js'

interface ToolbarProps {
  editor: Editor
  labels: Labels
  items: ToolbarEntry[][]
  panel: Panel
  onPanelChange: (panel: Panel) => void
  sourceMode: boolean
  onSourceModeChange: (on: boolean) => void
}

const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault()

/** One tab stop for a whole toolbar, arrow keys inside it (the ARIA toolbar pattern). */
function useRovingFocus(first: string) {
  const root = useRef<HTMLDivElement>(null)
  const [stop, setStop] = useState(first)

  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    // Keys pressed inside an open panel are not for the toolbar.
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || !target.matches('[data-item]')) return
    const controls = Array.from(root.current!.querySelectorAll<HTMLElement>('[data-item]'))
    const index = controls.indexOf(target)
    const last = controls.length - 1
    const next =
      event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : index <= 0 ? last : index - 1
    event.preventDefault()
    controls[next]?.focus()
  }
  const itemProps = (name: string) => ({ 'data-item': name, tabIndex: stop === name ? 0 : -1, onFocus: () => setStop(name) })
  return { root, onKeyDown, itemProps }
}

/** Width the toolbar needs to stay on one line, in px. Decides when the phone layout takes over. */
export function toolbarWidth(items: ToolbarEntry[][]) {
  return items.reduce((sum, group) => sum + 11 + group.reduce((width, item) => width + (item === 'blockType' ? 120 : 36), 0), 16)
}

export function Toolbar({ editor, labels, items, panel, onPanelChange, sourceMode, onSourceModeChange, renderPanel }: ToolbarProps & {
  /** Returns the open panel for an item, to be placed under its button. */
  renderPanel: (item: ToolbarItem) => ReactNode
}) {
  const { root, onKeyDown, itemProps } = useRovingFocus(items[0]?.[0] ? entryName(items[0][0]) : '')
  const { active, can, block } = useActionState(editor)
  const customState = useCustomState(editor, customButtons(items.flat()))
  const toggle = (name: Exclude<Panel, null>) => onPanelChange(panel === name ? null : name)

  const button = (item: ButtonItem) => {
    const Icon = ICONS[item]
    const opens = isPanelItem(item)
    const off = (sourceMode && item !== 'viewSource') || can[item] === false
    const pressed = item === 'viewSource' ? sourceMode : item === 'link' || (item in COMMANDS && COMMANDS[item as keyof typeof COMMANDS].active) ? !!active[item] && !sourceMode : undefined
    const shortcut = SHORTCUTS[item]
    const run = () => {
      if (opens) toggle(item)
      else if (item === 'viewSource') onSourceModeChange(!sourceMode)
      else COMMANDS[item].run(editor)
    }
    return (
      <button
        type="button"
        className="nulis-button"
        aria-label={labels[item]}
        aria-pressed={pressed}
        aria-expanded={opens ? panel === item : undefined}
        aria-haspopup={opens ? 'dialog' : undefined}
        // aria-disabled keeps the button reachable with arrow keys.
        aria-disabled={off || undefined}
        // Keeps the text selection while clicking.
        onMouseDown={keepSelection}
        onClick={() => !off && run()}
        {...itemProps(item)}
      >
        <Icon size={18} strokeWidth={1.9} aria-hidden />
        <span className="nulis-tip" aria-hidden>
          {labels[item]}
          {shortcut && <span>{formatShortcut(shortcut)}</span>}
        </span>
      </button>
    )
  }

  const customButton = (custom: ToolbarButton) => {
    const { active: pressed, off: disabled } = customState[custom.name] ?? { active: undefined, off: false }
    const off = sourceMode || disabled
    return (
      <button
        type="button"
        className="nulis-button"
        aria-label={custom.label}
        aria-pressed={pressed === undefined ? undefined : pressed && !sourceMode}
        aria-disabled={off || undefined}
        onMouseDown={keepSelection}
        onClick={() => !off && custom.onClick(editor)}
        {...itemProps(custom.name)}
      >
        <CustomIcon icon={custom.icon} />
        <span className="nulis-tip" aria-hidden>
          {custom.label}
        </span>
      </button>
    )
  }

  const entry = (item: ToolbarEntry) => {
    if (typeof item !== 'string') return customButton(item)
    if (item !== 'blockType') return button(item)
    return (
      <button
        type="button"
        className="nulis-select"
        aria-label={labels.blockType}
        aria-haspopup="menu"
        aria-expanded={panel === 'blockType'}
        aria-disabled={sourceMode || undefined}
        onMouseDown={keepSelection}
        onClick={() => !sourceMode && toggle('blockType')}
        {...itemProps(item)}
      >
        <span>{blockLabel(labels, block)}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
    )
  }

  return (
    <div ref={root} className="nulis-toolbar" role="toolbar" aria-label={labels.toolbar} onKeyDown={onKeyDown}>
      {items.map((group) => {
        const names = group.map(entryName)
        return (
          <div key={names.join()} className="nulis-group" data-end={names.join() === 'viewSource' || undefined}>
            {group.map((item) => (
              <div key={entryName(item)} className="nulis-item">
                {entry(item)}
                {typeof item === 'string' && renderPanel(item)}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

const QUICK: ButtonItem[] = ['bold', 'italic', 'bulletList', 'link', 'undo', 'redo']

/** The phone toolbar: it sits at the bottom, above the keyboard, and everything fits without scrolling. */
export function Dock({ editor, labels, items, panel, onPanelChange, sourceMode, onSourceModeChange }: ToolbarProps) {
  const entries = items.flat()
  const all = builtIns(entries)
  const { active, can } = useActionState(editor)
  const { root, onKeyDown, itemProps } = useRovingFocus('insert')

  if (sourceMode) {
    return (
      <div className="nulis-dock">
        <button type="button" className="nulis-action" data-wide onClick={() => onSourceModeChange(false)}>
          <CodeXml size={18} aria-hidden />
          {labels.backToText}
        </button>
      </div>
    )
  }

  const opener = (name: 'insert' | 'format', children: ReactNode) => (
    <button type="button" className="nulis-button" aria-label={labels[name]} aria-haspopup="dialog" aria-expanded={panel === name} onMouseDown={keepSelection} onClick={() => onPanelChange(name)} {...itemProps(name)}>
      {children}
    </button>
  )

  return (
    <div ref={root} className="nulis-dock" role="toolbar" aria-label={labels.toolbar} onKeyDown={onKeyDown}>
      {(INSERT_ITEMS.some((item) => all.includes(item)) || all.length < entries.length) && opener('insert', <Plus size={21} strokeWidth={1.9} aria-hidden />)}
      {FORMAT_ITEMS.some((item) => all.includes(item)) && opener('format', <span className="nulis-aa">Aa</span>)}
      {QUICK.filter((item) => all.includes(item)).map((item) => {
        const Icon = ICONS[item]
        const off = can[item] === false
        const isToggle = item !== 'undo' && item !== 'redo'
        return (
          <button
            key={item}
            type="button"
            className="nulis-button"
            aria-label={labels[item]}
            aria-pressed={isToggle ? !!active[item] : undefined}
            aria-disabled={off || undefined}
            // Without this, tapping a button would close the keyboard.
            onMouseDown={keepSelection}
            onClick={() => {
              if (off) return
              if (item === 'link') onPanelChange('link')
              else COMMANDS[item as keyof typeof COMMANDS].run(editor)
            }}
            {...itemProps(item)}
          >
            <Icon size={21} strokeWidth={1.9} aria-hidden />
          </button>
        )
      })}
    </div>
  )
}
