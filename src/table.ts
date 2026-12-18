import type { Editor } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { addColumn, addRow, TableMap } from '@tiptap/pm/tables'

export interface ActiveTable {
  node: Node
  pos: number
}

/** The table around the cursor. */
export function findTable(editor: Editor): ActiveTable | null {
  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name === 'table') return { node, pos: $from.before(depth) }
  }
  return null
}

export function hasHeaderRow(table: Node): boolean {
  const row = table.firstChild
  if (!row?.childCount) return false
  let header = true
  row.forEach((cell) => (header &&= cell.type.name === 'tableHeader'))
  return header
}

/** Adds a row or column after the last one, wherever the cursor is. */
export function extendTable(editor: Editor, direction: 'row' | 'column') {
  const table = findTable(editor)
  if (!table) return
  const map = TableMap.get(table.node)
  const rect = { map, table: table.node, tableStart: table.pos + 1, left: 0, top: 0, right: map.width, bottom: map.height }
  const { tr } = editor.state
  editor.view.dispatch(direction === 'row' ? addRow(tr, rect, map.height) : addColumn(tr, rect, map.width))
  editor.view.focus()
}
