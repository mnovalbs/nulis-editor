import { type Editor, getMarkRange } from '@tiptap/core'
import { Check, CircleAlert, ImageUp } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react'
import { type BlockValue, type ButtonItem, COMMANDS, type CommandItem, customButtons, ICONS, setBlock, type ToolbarButton, type ToolbarEntry, type ToolbarItem, useActionState, useCustomState } from './actions.js'
import { HEADING_LEVELS } from './extensions.js'
import { normalizeUrl } from './html.js'
import type { Labels } from './labels.js'
import { submitOnEnter } from './Overlay.js'

interface PanelProps {
  editor: Editor
  labels: Labels
  onClose: () => void
}

function blockOptions(labels: Labels, current: BlockValue): { value: BlockValue; label: string }[] {
  const headings = HEADING_LEVELS.map((level) => ({ value: `h${level}` as BlockValue, label: `${labels.heading} ${level}` }))
  // Only listed when the cursor is in one, so the menu always has a current item.
  if (current === 'h5' || current === 'h6') headings.push({ value: current, label: `${labels.heading} ${current[1]}` })
  return [{ value: 'p', label: labels.paragraph }, ...headings, { value: 'code', label: labels.codeBlock }]
}

export function blockLabel(labels: Labels, current: BlockValue) {
  return blockOptions(labels, current).find((option) => option.value === current)!.label
}

/** Each style is shown in its own size, so the menu doubles as a preview. */
export function BlockMenu({ editor, labels, onClose }: PanelProps) {
  const { block } = useActionState(editor)
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = Array.from(event.currentTarget.querySelectorAll('button'))
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }
  return (
    <div className="nulis-menu" role="menu" aria-label={labels.blockType} onKeyDown={move}>
      {blockOptions(labels, block).map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="menuitemradio"
          aria-checked={value === block}
          data-autofocus={value === block || undefined}
          data-block={value}
          onClick={() => {
            setBlock(editor, value)
            onClose()
          }}
        >
          <span>{label}</span>
          {value === block && <Check size={18} aria-hidden />}
        </button>
      ))}
    </div>
  )
}

function Field({ label, error, hint, autoFocus, ...input }: {
  label: string
  error?: string | false
  hint?: string
  autoFocus?: boolean
  value: string
  onChange: (value: string) => void
  placeholder?: string
  url?: boolean
}) {
  const id = useId()
  const note = error || hint
  return (
    <div className="nulis-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="nulis-input"
        value={input.value}
        onChange={(event) => input.onChange(event.target.value)}
        placeholder={input.placeholder}
        aria-invalid={!!error || undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        data-autofocus={autoFocus || undefined}
        {...(input.url && { inputMode: 'url', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false })}
      />
      {error ? (
        <p id={`${id}-note`} className="nulis-error" role="alert">
          <CircleAlert size={16} aria-hidden />
          <span>{error}</span>
        </p>
      ) : (
        hint && (
          <p id={`${id}-note`} className="nulis-hint">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

function Buttons({ labels, onClose, submit, label }: { labels: Labels; onClose: () => void; submit: () => void; label: string }) {
  return (
    <div className="nulis-form-buttons">
      <button type="button" className="nulis-action" data-cancel onClick={onClose}>
        {labels.cancel}
      </button>
      <button type="button" className="nulis-action" data-primary onClick={submit}>
        {label}
      </button>
    </div>
  )
}

export function LinkForm({ editor, labels, onClose }: PanelProps) {
  // Read once, when the panel opens.
  const [initial] = useState(() => {
    const { state } = editor
    const range = getMarkRange(state.selection.$from, state.schema.marks.link!) ?? { from: state.selection.from, to: state.selection.to }
    return { range, href: (editor.getAttributes('link').href as string | undefined) ?? '', needsText: range.from === range.to }
  })
  const [href, setHref] = useState(initial.href)
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState(false)

  const apply = () => {
    const url = normalizeUrl(href)
    if (!url) return setInvalid(true)
    const chain = editor.chain().focus()
    if (initial.needsText) {
      chain
        .insertContentAt(initial.range.from, { type: 'text', text: text.trim() || href.trim(), marks: [{ type: 'link', attrs: { href: url } }] })
        .unsetMark('link')
        .run()
    } else {
      chain.setTextSelection(initial.range).setLink({ href: url }).setTextSelection(initial.range.to).run()
    }
    onClose()
  }

  return (
    <div className="nulis-form" onKeyDown={submitOnEnter(apply)}>
      <Field
        label={labels.linkUrl}
        value={href}
        onChange={(value) => {
          setHref(value)
          setInvalid(false)
        }}
        placeholder={labels.linkPlaceholder}
        error={invalid && labels.invalidLink}
        url
        autoFocus
      />
      {initial.needsText && <Field label={labels.linkText} value={text} onChange={setText} />}
      <Buttons labels={labels} onClose={onClose} submit={apply} label={labels.applyLink} />
    </div>
  )
}

export interface PickedImage {
  src: string
  /** Read aloud to people who cannot see the image. */
  alt?: string
}

/** Inserts after the selection, so selected text is never replaced by a picture. */
export function insertImages(editor: Editor, images: PickedImage[]) {
  const content = images.map(({ src, alt = '' }) => ({ type: 'image', attrs: { src, alt } }))
  editor.chain().focus().insertContentAt(editor.state.selection.to, content).run()
}

export function ImageForm({ editor, labels, onClose, canUpload }: PanelProps & { canUpload: boolean }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [src, setSrc] = useState('')
  const [alt, setAlt] = useState('')
  const [invalid, setInvalid] = useState(false)

  const insert = () => {
    const url = normalizeUrl(src)
    if (!url || /^(mailto|tel):/i.test(url)) return setInvalid(true)
    insertImages(editor, [{ src: url, alt: alt.trim() }])
    onClose()
  }

  return (
    <div className="nulis-form" onKeyDown={submitOnEnter(insert)}>
      {canUpload && (
        <>
          <button type="button" className="nulis-choose" data-autofocus onClick={() => fileInput.current?.click()}>
            <ImageUp size={26} strokeWidth={1.8} aria-hidden />
            <span>{labels.chooseImage}</span>
            <span className="nulis-choose-hint">{labels.chooseImageHint}</span>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              if (!files.length) return
              editor.chain().focus().uploadImages(files, alt.trim()).run()
              onClose()
            }}
          />
        </>
      )}
      <Field
        label={labels.imageUrl}
        value={src}
        onChange={(value) => {
          setSrc(value)
          setInvalid(false)
        }}
        placeholder="https://"
        error={invalid && labels.invalidLink}
        url
        autoFocus={!canUpload}
      />
      <Field label={labels.imageAlt} value={alt} onChange={setAlt} hint={labels.imageAltHint} />
      <Buttons labels={labels} onClose={onClose} submit={insert} label={labels.insertImage} />
    </div>
  )
}

export function insertTable(editor: Editor, rows = 3, cols = 3) {
  editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()
}

const MAX_ROWS = 5
const MAX_COLS = 6

export function TablePicker({ editor, labels, onClose }: PanelProps) {
  const [[rows, cols], setSize] = useState([3, 3])
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[event.key]
    if (!step) return
    event.preventDefault()
    const row = Math.min(MAX_ROWS, Math.max(1, rows! + step[0]!))
    const col = Math.min(MAX_COLS, Math.max(1, cols! + step[1]!))
    event.currentTarget.querySelector<HTMLElement>(`[data-cell="${row}-${col}"]`)?.focus()
  }
  return (
    <div className="nulis-table-picker">
      <div className="nulis-cells" role="group" aria-label={labels.tableSize} onKeyDown={move}>
        {Array.from({ length: MAX_ROWS * MAX_COLS }, (_, index) => {
          const row = Math.floor(index / MAX_COLS) + 1
          const col = (index % MAX_COLS) + 1
          const current = row === rows && col === cols
          return (
            <button
              key={index}
              type="button"
              data-cell={`${row}-${col}`}
              data-on={(row <= rows! && col <= cols!) || undefined}
              data-autofocus={current || undefined}
              tabIndex={current ? 0 : -1}
              aria-label={`${row} ${labels.rows}, ${col} ${labels.columns}`}
              onMouseEnter={() => setSize([row, col])}
              onFocus={() => setSize([row, col])}
              onClick={() => {
                insertTable(editor, row, col)
                onClose()
              }}
            />
          )
        })}
      </div>
      <span aria-hidden>
        {rows} {labels.rows}, {cols} {labels.columns}
      </span>
    </div>
  )
}

const FORMAT_ROWS: CommandItem[][] = [
  ['bold', 'italic', 'underline', 'strike', 'code'],
  ['bulletList', 'orderedList', 'blockquote'],
  ['alignLeft', 'alignCenter', 'alignRight'],
]
export const FORMAT_ITEMS: ToolbarItem[] = ['blockType', 'clearFormatting', ...FORMAT_ROWS.flat()]

/** Phones: all formatting in one sheet that stays open while you try things. */
export function FormatPanel({ editor, labels, items }: PanelProps & { items: ToolbarItem[] }) {
  const { active, can, block } = useActionState(editor)
  const has = (item: ToolbarItem) => items.includes(item)
  return (
    <div className="nulis-format">
      {has('blockType') && (
        <div className="nulis-format-row" data-columns="3">
          {blockOptions(labels, block).map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={value === block} onClick={() => setBlock(editor, value)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {FORMAT_ROWS.map((row) => row.filter(has)).filter((row) => row.length).map((row) => (
        <div key={row[0]} className="nulis-format-row" data-columns={row.length}>
          {row.map((item) => {
            const Icon = ICONS[item]
            return (
              <button key={item} type="button" aria-label={labels[item]} aria-pressed={!!active[item]} aria-disabled={!can[item] || undefined} onClick={() => can[item] && COMMANDS[item].run(editor)}>
                <Icon size={21} strokeWidth={1.9} aria-hidden />
              </button>
            )
          })}
        </div>
      ))}
      {has('clearFormatting') && (
        <button type="button" className="nulis-action" onClick={() => COMMANDS.clearFormatting.run(editor)}>
          <ICONS.clearFormatting size={18} aria-hidden />
          {labels.clearFormatting}
        </button>
      )}
    </div>
  )
}

export const INSERT_ITEMS: ButtonItem[] = ['image', 'table', 'horizontalRule', 'viewSource']

export function InsertPanel({ editor, labels, items, onPick }: Omit<PanelProps, 'onClose'> & { items: ToolbarEntry[]; onPick: (item: ButtonItem | ToolbarButton) => void }): ReactNode {
  const { can } = useActionState(editor)
  const custom = customButtons(items)
  const customState = useCustomState(editor, custom)
  const hints: Partial<Record<ButtonItem, string>> = {
    image: labels.imageHint,
    table: labels.tableHint,
    horizontalRule: labels.horizontalRuleHint,
    viewSource: labels.viewSourceHint,
  }
  const row = (key: string, icon: ReactNode, label: string, hint: string | undefined, off: boolean, pick: () => void, pressed?: boolean) => (
    <button key={key} type="button" aria-label={label} aria-pressed={pressed} aria-disabled={off || undefined} onClick={() => !off && pick()}>
      <span className="nulis-insert-icon">{icon}</span>
      <span className="nulis-insert-text">
        <span>{label}</span>
        {hint && <span className="nulis-insert-hint">{hint}</span>}
      </span>
    </button>
  )
  return (
    <div className="nulis-insert">
      {INSERT_ITEMS.filter((item) => items.includes(item)).map((item) => {
        const Icon = ICONS[item]
        return row(item, <Icon size={22} strokeWidth={1.9} aria-hidden />, labels[item], hints[item], can[item] === false, () => onPick(item))
      })}
      {custom.map((button) => {
        const { active, off } = customState[button.name] ?? { active: undefined, off: false }
        return row(button.name, <CustomIcon icon={button.icon} />, button.label, button.hint, off, () => onPick(button), active)
      })}
    </div>
  )
}

export function CustomIcon({ icon }: { icon: ReactNode }) {
  return (
    <span className="nulis-custom-icon" aria-hidden>
      {icon}
    </span>
  )
}
