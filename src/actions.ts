import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import {
  Bold,
  Code,
  CodeXml,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  type LucideIcon,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Table,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  Underline,
  Undo2,
} from 'lucide-react'
import type { ReactNode } from 'react'

export type ToolbarItem =
  | 'undo'
  | 'redo'
  | 'blockType'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code'
  | 'clearFormatting'
  | 'bulletList'
  | 'orderedList'
  | 'blockquote'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'link'
  | 'image'
  | 'table'
  | 'horizontalRule'
  | 'viewSource'

/** A button of your own in the toolbar. On phones it is listed in the "Insert" sheet. */
export interface ToolbarButton {
  /** Unique, and different from the built-in names. */
  name: string
  /** Read by screen readers, and shown in the tooltip and on phones. */
  label: string
  /** Any SVG icon. It is scaled to fit. */
  icon: ReactNode
  /** A second line under the label on phones. */
  hint?: string
  onClick: (editor: Editor) => void
  /** Makes the button a toggle: return true to show it as pressed. */
  isActive?: (editor: Editor) => boolean
  isDisabled?: (editor: Editor) => boolean
}

export type ToolbarEntry = ToolbarItem | ToolbarButton

export const entryName = (entry: ToolbarEntry) => (typeof entry === 'string' ? entry : entry.name)
export const builtIns = (entries: ToolbarEntry[]) => entries.filter((entry) => typeof entry === 'string')
export const customButtons = (entries: ToolbarEntry[]) => entries.filter((entry) => typeof entry !== 'string')

/** Each inner array is a group, separated by a divider. */
export const defaultToolbar: ToolbarItem[][] = [
  ['undo', 'redo'],
  ['blockType'],
  ['bold', 'italic', 'underline', 'strike', 'code', 'clearFormatting'],
  ['bulletList', 'orderedList', 'blockquote'],
  ['alignLeft', 'alignCenter', 'alignRight'],
  ['link', 'image', 'table', 'horizontalRule'],
  ['viewSource'],
]

/** What is open on top of the editor. `format` and `insert` exist on phones only. */
export type Panel = 'blockType' | 'link' | 'image' | 'table' | 'format' | 'insert' | null

export type ButtonItem = Exclude<ToolbarItem, 'blockType'>

export const ICONS: Record<ButtonItem, LucideIcon> = {
  undo: Undo2,
  redo: Redo2,
  bold: Bold,
  italic: Italic,
  underline: Underline,
  strike: Strikethrough,
  code: Code,
  clearFormatting: RemoveFormatting,
  bulletList: List,
  orderedList: ListOrdered,
  blockquote: Quote,
  alignLeft: TextAlignStart,
  alignCenter: TextAlignCenter,
  alignRight: TextAlignEnd,
  link: Link,
  image: Image,
  table: Table,
  horizontalRule: Minus,
  viewSource: CodeXml,
}

/** Items that open a panel instead of doing something right away. */
export const PANEL_ITEMS = ['link', 'image', 'table'] as const
export type PanelItem = (typeof PANEL_ITEMS)[number]
export const isPanelItem = (item: ToolbarItem): item is PanelItem => (PANEL_ITEMS as readonly string[]).includes(item)

export type CommandItem = Exclude<ButtonItem, PanelItem | 'viewSource'>

interface CommandSpec {
  run: (editor: Editor) => void
  /** Present on toggles only. Plain actions have no pressed state. */
  active?: (editor: Editor) => boolean
  can?: (editor: Editor) => boolean
  shortcut?: string
}

export const COMMANDS: Record<CommandItem, CommandSpec> = {
  undo: { run: (e) => e.chain().focus().undo().run(), can: (e) => e.can().undo(), shortcut: 'Mod+Z' },
  redo: { run: (e) => e.chain().focus().redo().run(), can: (e) => e.can().redo(), shortcut: 'Mod+Shift+Z' },
  bold: { run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive('bold'), can: (e) => e.can().toggleBold(), shortcut: 'Mod+B' },
  italic: { run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive('italic'), can: (e) => e.can().toggleItalic(), shortcut: 'Mod+I' },
  underline: { run: (e) => e.chain().focus().toggleUnderline().run(), active: (e) => e.isActive('underline'), can: (e) => e.can().toggleUnderline(), shortcut: 'Mod+U' },
  strike: { run: (e) => e.chain().focus().toggleStrike().run(), active: (e) => e.isActive('strike'), can: (e) => e.can().toggleStrike(), shortcut: 'Mod+Shift+S' },
  code: { run: (e) => e.chain().focus().toggleCode().run(), active: (e) => e.isActive('code'), can: (e) => e.can().toggleCode(), shortcut: 'Mod+E' },
  clearFormatting: { run: (e) => e.chain().focus().unsetAllMarks().clearNodes().unsetTextAlign().run() },
  bulletList: { run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive('bulletList'), shortcut: 'Mod+Shift+8' },
  orderedList: { run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive('orderedList'), shortcut: 'Mod+Shift+7' },
  blockquote: { run: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive('blockquote'), shortcut: 'Mod+Shift+B' },
  alignLeft: {
    run: (e) => e.chain().focus().unsetTextAlign().run(),
    active: (e) => !['center', 'right', 'justify'].some((align) => e.isActive({ textAlign: align })),
    shortcut: 'Mod+Shift+L',
  },
  alignCenter: { run: (e) => e.chain().focus().toggleTextAlign('center').run(), active: (e) => e.isActive({ textAlign: 'center' }), shortcut: 'Mod+Shift+E' },
  alignRight: { run: (e) => e.chain().focus().toggleTextAlign('right').run(), active: (e) => e.isActive({ textAlign: 'right' }), shortcut: 'Mod+Shift+R' },
  horizontalRule: { run: (e) => e.chain().focus().setHorizontalRule().run() },
}

export const SHORTCUTS: Partial<Record<ButtonItem, string>> = {
  ...Object.fromEntries(Object.entries(COMMANDS).map(([item, spec]) => [item, spec.shortcut])),
  link: 'Mod+K',
}

export type BlockValue = 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'code'

export function setBlock(editor: Editor, value: BlockValue) {
  const chain = editor.chain().focus()
  if (value === 'p') chain.setParagraph().run()
  else if (value === 'code') chain.setCodeBlock().run()
  else chain.setHeading({ level: Number(value[1]) as 1 | 2 | 3 | 4 | 5 | 6 }).run()
}

export interface ActionState {
  active: Partial<Record<ButtonItem, boolean>>
  can: Partial<Record<ButtonItem, boolean>>
  block: BlockValue
}

/** Which buttons are pressed and which can be used at the cursor. */
export function useActionState(editor: Editor): ActionState {
  return useEditorState({
    editor,
    selector: ({ editor: e }): ActionState => {
      const inCode = e.isActive('codeBlock')
      const active: ActionState['active'] = { link: e.isActive('link') }
      const can: ActionState['can'] = {
        link: !inCode,
        image: !inCode,
        // Nested tables survive in few places the HTML may end up, such as email.
        table: !e.isActive('table'),
      }
      for (const item of Object.keys(COMMANDS) as CommandItem[]) {
        active[item] = COMMANDS[item].active?.(e)
        can[item] = COMMANDS[item].can?.(e) ?? true
      }
      const level = e.isActive('heading') ? (e.getAttributes('heading').level as number) : 0
      return { active, can, block: inCode ? 'code' : level ? (`h${level}` as BlockValue) : 'p' }
    },
  })
}

/** The same for buttons the app added, by name. */
export function useCustomState(editor: Editor, buttons: ToolbarButton[]) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) =>
      Object.fromEntries(buttons.map((button) => [button.name, { active: button.isActive?.(e), off: button.isDisabled?.(e) ?? false }])),
  })
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function formatShortcut(shortcut: string) {
  return isMac ? shortcut.replace('Mod+', '⌘').replace('Shift+', '⇧') : shortcut.replace('Mod', 'Ctrl')
}
