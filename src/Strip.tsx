import { type Editor, isNodeSelection } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { CircleAlert, ExternalLink, Link as LinkIcon, type LucideIcon, Minus, PanelTop, Pencil, Plus, TableCellsMerge, TableCellsSplit, Trash2, Unlink, X } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { normalizeUrl, type UnsupportedElement } from './html.js'
import type { Labels } from './labels.js'
import { findTable, hasHeaderRow } from './table.js'

interface StripProps {
  editor: Editor
  labels: Labels
  compact: boolean
  onEditLink: () => void
}

const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault()

function Action({ icon: Icon, label, ...props }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; primary?: boolean; off?: boolean; pressed?: boolean }) {
  return (
    <button
      type="button"
      className="nulis-action"
      data-small
      data-danger={props.danger || undefined}
      data-primary={props.primary || undefined}
      aria-pressed={props.pressed}
      aria-disabled={props.off || undefined}
      onMouseDown={keepSelection}
      onClick={() => !props.off && props.onClick()}
    >
      <Icon size={16} aria-hidden />
      <span>{label}</span>
    </button>
  )
}

function IconAction({ icon: Icon, label, onClick, danger, bare }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; bare?: boolean }) {
  return (
    <button type="button" className="nulis-square" data-danger={danger || undefined} data-bare={bare || undefined} aria-label={label} title={label} onMouseDown={keepSelection} onClick={onClick}>
      <Icon size={bare ? 18 : 16} aria-hidden />
    </button>
  )
}

function LinkStrip({ editor, labels, compact, onEditLink, href }: StripProps & { href: string }) {
  const target = normalizeUrl(href)
  return (
    <>
      <LinkIcon size={16} aria-hidden className="nulis-strip-icon" />
      <span className="nulis-strip-url">{href.replace(/^(https?:\/\/|mailto:|tel:)/, '')}</span>
      {target &&
        (compact ? null : (
          <a className="nulis-action" data-small href={target} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} aria-hidden />
            <span>{labels.openLink}</span>
          </a>
        ))}
      <Action icon={Pencil} label={labels.editLink} onClick={onEditLink} />
      <Action icon={Unlink} label={labels.removeLink} onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()} />
    </>
  )
}

function ImageStrip({ editor, labels, compact, alt, pos }: StripProps & { alt: string; pos: number }) {
  const id = useId()
  return (
    <>
      <label htmlFor={id}>{labels.imageAltShort}</label>
      <input
        id={id}
        className="nulis-input"
        value={alt}
        // Changes the attribute in place. Replacing the node would drop the selection, and this strip with it.
        onChange={(event) => editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, 'alt', event.target.value))}
        onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      />
      <span className="nulis-spacer" />
      {compact ? (
        <IconAction icon={Trash2} label={labels.deleteImage} danger bare onClick={() => editor.chain().focus().deleteSelection().run()} />
      ) : (
        <>
          <Action icon={Trash2} label={labels.deleteImage} danger onClick={() => editor.chain().focus().deleteSelection().run()} />
          <IconAction icon={X} label={labels.done} bare onClick={() => editor.chain().focus().setTextSelection(pos + 1).run()} />
        </>
      )}
    </>
  )
}

function TableStrip({ editor, labels, compact, header, canMerge, canSplit }: StripProps & { header: boolean; canMerge: boolean; canSplit: boolean }) {
  const run = {
    addRow: () => editor.chain().focus().addRowAfter().run(),
    deleteRow: () => editor.chain().focus().deleteRow().run(),
    addColumn: () => editor.chain().focus().addColumnAfter().run(),
    deleteColumn: () => editor.chain().focus().deleteColumn().run(),
    mergeOrSplit: () => editor.chain().focus().mergeOrSplit().run(),
    header: () => editor.chain().focus().toggleHeaderRow().run(),
    remove: () => editor.chain().focus().deleteTable().run(),
  }
  const splits = canSplit && !canMerge
  const MergeIcon = splits ? TableCellsSplit : TableCellsMerge

  if (compact) {
    const tool = (label: string, text: string, Icon: LucideIcon, onClick: () => void, extra: { pressed?: boolean; off?: boolean; danger?: boolean } = {}): ReactNode => (
      <button
        type="button"
        className="nulis-stacked"
        aria-label={label}
        aria-pressed={extra.pressed}
        aria-disabled={extra.off || undefined}
        data-danger={extra.danger || undefined}
        onMouseDown={keepSelection}
        onClick={() => !extra.off && onClick()}
      >
        <Icon size={19} aria-hidden />
        <span>{text}</span>
      </button>
    )
    return (
      <>
        {tool(labels.addRow, labels.row, Plus, run.addRow)}
        {tool(labels.addColumn, labels.column, Plus, run.addColumn)}
        {tool(labels.deleteRow, labels.row, Minus, run.deleteRow)}
        {tool(labels.deleteColumn, labels.column, Minus, run.deleteColumn)}
        {tool(splits ? labels.splitCell : labels.mergeCells, splits ? labels.splitCellShort : labels.mergeCellsShort, MergeIcon, run.mergeOrSplit, { off: !canMerge && !canSplit })}
        {tool(labels.headerRow, labels.headerRowShort, PanelTop, run.header, { pressed: header })}
        {tool(labels.deleteTable, labels.deleteShort, Trash2, run.remove, { danger: true })}
      </>
    )
  }

  return (
    <>
      <div className="nulis-strip-group" role="group" aria-label={labels.row}>
        <span>{labels.row}</span>
        <IconAction icon={Plus} label={labels.addRow} onClick={run.addRow} />
        <IconAction icon={Minus} label={labels.deleteRow} onClick={run.deleteRow} />
      </div>
      <div className="nulis-strip-group" role="group" aria-label={labels.column}>
        <span>{labels.column}</span>
        <IconAction icon={Plus} label={labels.addColumn} onClick={run.addColumn} />
        <IconAction icon={Minus} label={labels.deleteColumn} onClick={run.deleteColumn} />
      </div>
      <Action icon={MergeIcon} label={splits ? labels.splitCell : labels.mergeCells} primary={canMerge || canSplit} off={!canMerge && !canSplit} onClick={run.mergeOrSplit} />
      <Action icon={PanelTop} label={labels.headerRow} pressed={header} onClick={run.header} />
      <span className="nulis-spacer" />
      <Action icon={Trash2} label={labels.deleteTable} danger onClick={run.remove} />
    </>
  )
}

/**
 * The line under the text. The toolbar adds things; this strip changes whatever
 * the cursor is on. It is always there, so showing tools never moves the text.
 */
export function Strip(props: StripProps) {
  const { editor, labels, compact } = props
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const { selection } = e.state
      const image = isNodeSelection(selection) && selection.node.type.name === 'image' ? selection : null
      const table = findTable(e)
      return {
        words: e.getText({ blockSeparator: ' ' }).match(/\S+/g)?.length ?? 0,
        image: image && { pos: image.from, alt: (image.node.attrs.alt as string | null) ?? '' },
        href: e.isActive('link') ? ((e.getAttributes('link').href as string | undefined) ?? '') : null,
        table: table && { header: hasHeaderRow(table.node), canMerge: e.can().mergeCells(), canSplit: e.can().splitCell() },
      }
    },
  })

  const kind = state.image ? 'image' : state.href !== null ? 'link' : state.table ? 'table' : 'words'
  if (compact && kind === 'words') return null

  return (
    <div className="nulis-strip" data-kind={kind}>
      {state.image ? (
        <ImageStrip {...props} {...state.image} />
      ) : state.href !== null ? (
        <LinkStrip {...props} href={state.href} />
      ) : state.table ? (
        <TableStrip {...props} {...state.table} />
      ) : (
        <span className="nulis-count">
          {state.words} {labels.words}
        </span>
      )}
    </div>
  )
}

/** Under the HTML view: what will not survive, or nothing. */
export function SourceStrip({ labels, unsupported }: { labels: Labels; unsupported: UnsupportedElement[] }) {
  if (!unsupported.length) return <div className="nulis-strip" />
  return (
    <div className="nulis-strip" data-kind="warning" role="status">
      <CircleAlert size={18} aria-hidden />
      <div>
        {unsupported.slice(0, 3).map(({ line, tag }, index) => (
          <div key={index}>
            {labels.line} {line}: {tag} {labels.unsupported}
          </div>
        ))}
        {unsupported.length > 3 && <div>+{unsupported.length - 3}</div>}
      </div>
    </div>
  )
}
