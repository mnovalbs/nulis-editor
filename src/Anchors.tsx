import { type Editor, isNodeSelection } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Labels } from './labels.js'
import { extendTable, findTable } from './table.js'

interface Box {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Controls drawn on top of the content: the + bars along a table and the size of
 * a selected image. They live next to the content, never in it, so they cannot
 * leak into the saved HTML.
 */
export function Anchors({ editor, labels }: { editor: Editor; labels: Labels }) {
  const layer = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box | null>(null)

  const target = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const { selection } = e.state
      if (isNodeSelection(selection) && selection.node.type.name === 'image') return { kind: 'image' as const, pos: selection.from }
      const table = findTable(e)
      return table && { kind: 'table' as const, pos: table.pos }
    },
  })
  const kind = target?.kind
  const pos = target?.pos

  useEffect(() => {
    const dom = pos === undefined ? null : editor.view.nodeDOM(pos)
    const parent = layer.current
    if (!(dom instanceof HTMLElement) || !parent) return setBox(null)
    // The image inside its resize frame, or the scroll box around the table.
    const anchor = dom.querySelector('img') ?? dom
    const measure = () => {
      const a = anchor.getBoundingClientRect()
      const p = parent.getBoundingClientRect()
      setBox({ left: a.left - p.left, top: a.top - p.top, width: a.width, height: a.height })
    }
    measure()
    editor.on('transaction', measure)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(anchor)
    observer?.observe(parent)
    return () => {
      editor.off('transaction', measure)
      observer?.disconnect()
    }
  }, [editor, kind, pos])

  return (
    <div ref={layer} className="nulis-anchors">
      {box && kind === 'image' && (
        <span className="nulis-size" aria-hidden style={{ left: box.left + box.width, top: box.top + box.height }}>
          {Math.round(box.width)} × {Math.round(box.height)}
        </span>
      )}
      {box && kind === 'table' && (
        <>
          <button
            type="button"
            className="nulis-extend"
            aria-label={labels.addColumnEnd}
            title={labels.addColumnEnd}
            style={{ left: box.left + box.width + 5, top: box.top, width: 20, height: box.height }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => extendTable(editor, 'column')}
          >
            <Plus size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="nulis-extend"
            aria-label={labels.addRowEnd}
            title={labels.addRowEnd}
            style={{ left: box.left, top: box.top + box.height + 5, width: box.width, height: 20 }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => extendTable(editor, 'row')}
          >
            <Plus size={16} aria-hidden />
          </button>
        </>
      )}
    </div>
  )
}
